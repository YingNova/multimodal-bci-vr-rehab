using System;
using System.IO;
using System.IO.Compression;
using System.Drawing;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Win32;
using System.Reflection;
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
[assembly:AssemblyTitle("康游智创单机版 · 安装向导")]
[assembly:AssemblyProduct("康游智创单机版")]
[assembly:AssemblyVersion("1.0.0.0")]

class Setup:Form {
    const string Title="康游智创单机版", Entry="康游智创单机版.exe", Marker="Kangyou.files";
    const string Reg=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\KangyouBCI.Standalone";
    const string Digest="__DIGEST__";
    static string Self=Application.ExecutablePath;
    static string Home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","KangyouBCI");
    static string Exe {get{return Path.Combine(Home,Entry);}}
    static bool testing=false;
    static string[] owned;
    static Label message;
    static ProgressBar bar;
    static Button go;
    static CheckBox desk;
    static bool busy=false;
    static string Hex(byte[] bytes){return BitConverter.ToString(bytes).Replace("-","").ToLowerInvariant();}
    static string Link(bool desktop){
        return Path.Combine(Environment.GetFolderPath(desktop?Environment.SpecialFolder.DesktopDirectory:Environment.SpecialFolder.Programs),Title+".lnk");
    }
    static void Shortcut(bool desktop){
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link=shell.CreateShortcut(Link(desktop));
        link.TargetPath=Exe;link.WorkingDirectory=Home;link.IconLocation=Exe+",0";link.Description=Title;link.Save();
    }
    static void Register(bool desktop){
        if(testing)return;
        using(var reg=Registry.CurrentUser.CreateSubKey(Reg)){
            reg.SetValue("DisplayName",Title);
            reg.SetValue("DisplayVersion","1.0.0");reg.SetValue("DisplayIcon",Exe);
            reg.SetValue("InstallLocation",Home);
            reg.SetValue("UninstallString","\""+Path.Combine(Home,"Uninstall.exe")+"\" /uninstall");
            reg.SetValue("EstimatedSize",1220000);
            reg.SetValue("NoModify",1);reg.SetValue("NoRepair",1);
        }
        Shortcut(false);if(desktop)Shortcut(true);
    }
    static void CheckRoot(){
        if(!Path.IsPathRooted(Home)||!Path.GetFileName(Home).Equals("KangyouBCI",StringComparison.OrdinalIgnoreCase))
            throw new Exception("安装目录不正确。");
        Directory.CreateDirectory(Home);
        if((File.GetAttributes(Home)&FileAttributes.ReparsePoint)!=0)throw new Exception("安装目录不允许使用符号链接。");
        if(Directory.GetFileSystemEntries(Home).Length!=0&&!File.Exists(Path.Combine(Home,Marker)))
            throw new Exception("安装目录内存在其他文件，请先核对目录。");
    }
    static string Safe(string rel){
        string path=Path.GetFullPath(Path.Combine(Home,rel.Replace('/',Path.DirectorySeparatorChar)));
        if(!path.StartsWith(Home+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||rel.Contains(":")||rel.Contains("..")||Path.IsPathRooted(rel))
            throw new Exception("程序文件名无效。");
        for(string p=path;p!=Home;p=Path.GetDirectoryName(p)){
            if(String.IsNullOrEmpty(p)||((File.Exists(p)||Directory.Exists(p))&&(File.GetAttributes(p)&FileAttributes.ReparsePoint)!=0))
                throw new Exception("目录中有不安全的链接。");
        }
        return path;
    }
    static string[] Verify(byte[] bytes){
        using(var sha=SHA256.Create())if(Hex(sha.ComputeHash(bytes))!=Digest)throw new Exception("安装包校验失败，请重新获取完整文件。");
        return Encoding.UTF8.GetString(bytes).Split(new[]{'\n'},StringSplitOptions.RemoveEmptyEntries);
    }
    static void Install(Action<int> update){
        CheckRoot();
        using(var zip=ZipFile.OpenRead(Self)){
            var list=zip.GetEntry(Marker);
            if(list==null||list.Length>8000000)throw new Exception("请运行完整的安装包。");
            byte[] bytes;
            using(var s=list.Open())using(var mem=new MemoryStream()){s.CopyTo(mem);bytes=mem.ToArray();}
            owned=Verify(bytes);
            if(new DriveInfo(Path.GetPathRoot(Home)).AvailableFreeSpace<1500000000L && !File.Exists(Exe))
                throw new Exception("安装盘可用空间不足，请至少保留 1.5 GB。");
            if(File.Exists(Exe))using(File.Open(Exe,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){}
            File.WriteAllBytes(Path.Combine(Home,Marker),bytes);
            long count=0,total=0;
            foreach(var e in zip.Entries)total+=e.Length;
            byte[] buffer=new byte[512*1024];
            int last=-1;
            foreach(var line in owned){
                string rel=line.Substring(66);
                string path=Safe(rel);
                var entry=zip.GetEntry(rel);
                if(entry==null)throw new Exception("安装包缺少文件 "+rel);
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                string temp=Path.Combine(Path.GetDirectoryName(path),".ky-"+Guid.NewGuid().ToString("N")+".tmp");
                try {
                    using(var sha=SHA256.Create())using(var stream=entry.Open())using(var file=new FileStream(temp,FileMode.CreateNew,FileAccess.Write)){
                        int n;
                        while((n=stream.Read(buffer,0,buffer.Length))>0){
                            sha.TransformBlock(buffer,0,n,null,0);file.Write(buffer,0,n);count+=n;
                            int pct=(int)(count*100/total);
                            if(pct!=last){last=pct;update(pct);}
                        }
                        sha.TransformFinalBlock(new byte[0],0,0);
                        if(Hex(sha.Hash)!=line.Substring(0,64))throw new Exception("校验失败 "+rel);
                    }
                    if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
                }finally{if(File.Exists(temp))File.Delete(temp);}
            }
        }
        update(100);
    }
    static int Remove(){
        CheckRoot();
        string marker=Path.Combine(Home,Marker);
        if(!File.Exists(marker))throw new Exception("未找到已安装的文件清单。");
        var dirs=new HashSet<string>();
        foreach(string line in File.ReadAllLines(marker,Encoding.UTF8)){
            if(line.Length<67||line[64]!=' '||line[65]!=' ')continue;
            string path=Safe(line.Substring(66));
            if(File.Exists(path)){
                using(var sha=SHA256.Create())using(var f=File.OpenRead(path))
                    if(Hex(sha.ComputeHash(f))!=line.Substring(0,64))continue;
                File.Delete(path);
            }
            for(string dir=Path.GetDirectoryName(path);dir!=Home;dir=Path.GetDirectoryName(dir))dirs.Add(dir);
        }
        var sorted=new List<string>(dirs);sorted.Sort((x,y)=>y.Length.CompareTo(x.Length));
        foreach(var dir in sorted)if(Directory.Exists(dir)&&Directory.GetFileSystemEntries(dir).Length==0)Directory.Delete(dir);
        File.Delete(marker);
        if(Directory.GetFileSystemEntries(Home).Length==0)Directory.Delete(Home);
        if(!testing){
            foreach(var desktop in new[]{true,false})if(File.Exists(Link(desktop))){
                dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                dynamic link=shell.CreateShortcut(Link(desktop));
                if(String.Equals((string)link.TargetPath,Exe,StringComparison.OrdinalIgnoreCase))File.Delete(Link(desktop));
            }
            Registry.CurrentUser.DeleteSubKey(Reg,false);
            MessageBox.Show("已卸载单机版。本机账号和训练记录已保留。",Title);
        }
        return 0;
    }
    Label AddLine(string t,int left,int top,int w,int h,float size,Color color,bool bold){
        var l=new Label{Text=t,Location=new Point(left,top),Size=new Size(w,h),ForeColor=color,Font=new Font("Microsoft YaHei UI",size,bold?FontStyle.Bold:FontStyle.Regular)};
        Controls.Add(l);return l;
    }
    Setup(){
        AutoScaleMode=AutoScaleMode.Dpi;AutoScaleDimensions=new SizeF(96F,96F);
        Text=Title+" · 安装";ClientSize=new Size(610,406);BackColor=Color.White;
        StartPosition=FormStartPosition.CenterScreen;MaximizeBox=false;FormBorderStyle=FormBorderStyle.FixedDialog;
        Icon=Icon.ExtractAssociatedIcon(Self);Font=new Font("Microsoft YaHei UI",10);
        Color navy=Color.FromArgb(17,49,72),teal=Color.FromArgb(0,111,130);
        AddLine("康游智创    /    上肢康复训练",32,25,560,27,11,teal,true);
        AddLine("安装单机版",30,60,530,51,22,navy,true);
        AddLine("内含 5 款训练游戏和本地数据库，无需另装 Python 或 MySQL。\n使用真实头环时，需另装配套的 HybridBCI 平台。",33,120,550,60,10,navy,false);
        AddLine("安装位置",33,188,540,24,10,teal,true);
        AddLine(Home,33,213,552,43,9,navy,false);
        desk=new CheckBox{Text="创建桌面快捷方式",Location=new Point(34,253),Size=new Size(295,27),Checked=true};
        Controls.Add(desk);
        bar=new ProgressBar{Location=new Point(35,293),Size=new Size(540,8),Minimum=0,Maximum=100,Style=ProgressBarStyle.Continuous};
        Controls.Add(bar);
        message=AddLine("当前用户安装    ·    建议预留 3 GB 空间",32,331,370,63,9,navy,false);
        go=new Button{Text="开始安装",Location=new Point(418,322),Size=new Size(158,48),FlatStyle=FlatStyle.Flat,BackColor=teal,ForeColor=Color.White};
        go.FlatAppearance.BorderSize=0;Controls.Add(go);AcceptButton=go;
        FormClosing+=(s,e)=>{if(busy)e.Cancel=true;};
        go.Click+=Start;
    }
    async void Start(object sender,EventArgs e){
        if(go.Text=="打开单机版"){Process.Start(new ProcessStartInfo(Exe){WorkingDirectory=Home});Close();return;}
        go.Enabled=desk.Enabled=false;busy=true;message.Text="正在安装并校验文件…";
        try{
            await Task.Run(()=>Install(i=>BeginInvoke(new Action(()=>{bar.Value=i;message.Text="正在安装并校验文件    "+i+"%";}))));
            Register(desk.Checked);
            go.Text="打开单机版";message.Text="安装完成。首次使用请先注册本机账号。";
        }catch(Exception x){message.Text="安装未完成，请先关闭游戏及单机版后再试。";MessageBox.Show(x.Message,Title);}
        finally{busy=false;go.Enabled=true;}
    }
    [STAThread] static int Main(string[] args){
        AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling",false);AppContext.SetSwitch("Switch.System.IO.BlockLongPaths",false);
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        try{
            if(args.Length==1&&(args[0]=="/check"||args[0]=="/checkremove")){
                testing=true;Home=Path.Combine(Path.GetDirectoryName(Self),"validation","KangyouBCI");
                if(args[0]=="/checkremove")return Remove();
                Install(i=>{});return 0;
            }
            if(args.Length==1&&args[0]=="/uninstall"){
                if(MessageBox.Show("卸载单机版及五项游戏？本机账号与训练数据会保留。",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return 0;
                string runner=Path.Combine(Path.GetTempPath(),"Kangyou-"+Guid.NewGuid().ToString("N")+".exe");
                File.Copy(Self,runner,false);Process.Start(runner,"/remove-confirmed");return 0;
            }
            if(args.Length==1&&args[0]=="/remove-confirmed"){System.Threading.Thread.Sleep(800);return Remove();}
            Application.Run(new Setup());return 0;
        }catch(Exception ex){
            if(testing)File.WriteAllText(Path.Combine(Path.GetDirectoryName(Self),"validation-error.txt"),ex.ToString());
            else MessageBox.Show(ex.Message,Title);
            return 1;
        }
    }
}
