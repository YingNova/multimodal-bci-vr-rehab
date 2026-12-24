using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using System.Security.Cryptography;
class PreviewInstaller:Form {
    const string Folder="KangyouPreview-1.2.0";
    const string AppName="Kangyou-Preview.exe";
    const string Marker="KangyouPreview.sha256";
    static readonly string[] Names={AppName,"SkyClock.exe","Fingers.exe","Flight.exe","Forearm.exe","Fusion.exe","使用说明.txt"};
    TextBox path=new TextBox();
    Label preview=new Label();
    Button start=new Button();
    static string Resolve(string s){
        string raw=s.Trim().Trim('"').Replace('/','\\');
        if(raw.Length<3||!char.IsLetter(raw[0])||raw.Substring(1,2)!=":\\"||raw.IndexOf(':',2)>=0)throw new Exception("请选择本机磁盘上的完整路径。");
        var drive=new DriveInfo(raw.Substring(0,3));
        if(!drive.IsReady||drive.DriveType==DriveType.Network)throw new Exception("请选择可用的本地磁盘。");
        string full=Path.GetFullPath(raw).TrimEnd('\\');
        if(!string.Equals(Path.GetFileName(full),Folder,StringComparison.OrdinalIgnoreCase))full=Path.Combine(full+"\\",Folder);
        if(full.Length>218)throw new Exception("请选择较短的目录。");
        for(string p=full;!String.IsNullOrEmpty(p);p=Path.GetDirectoryName(p)){
            if(File.Exists(p)||Directory.Exists(p)&&(File.GetAttributes(p)&FileAttributes.ReparsePoint)!=0)
                throw new Exception("请使用实际文件夹，不能使用同名文件或目录链接。");
        }
        return full;
    }
    static string Hash(Stream stream){using(var alg=SHA256.Create())return BitConverter.ToString(alg.ComputeHash(stream)).Replace("-","").ToLowerInvariant();}
    static string FileHash(string path){using(var file=File.OpenRead(path))return Hash(file);}
    static void Install(string root){
        string home=Resolve(root);
        Directory.CreateDirectory(home);
        var marker=Path.Combine(home,Marker);
        if(Directory.GetFileSystemEntries(home).Length>0){
            if(!File.Exists(marker)||(File.GetAttributes(marker)&FileAttributes.ReparsePoint)!=0)throw new Exception("已有同名目录，请选择其他安装位置。");
            var lines=File.ReadAllLines(marker);
            if(lines.Length!=Names.Length)throw new Exception("目录不为空，请换一个位置。");
            for(int i=0;i<Names.Length;i++){
                string path=Path.Combine(home,Names[i]);
                if(File.Exists(path)&&((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0||lines[i]!=FileHash(path)))
                    throw new Exception("原目录文件被修改，请选择其他位置。");
            }
        }
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("bundle")){
            if(Hash(stream)!="APP_HASH")throw new Exception("安装文件校验失败。");
            stream.Position=0;
            using(var archive=new ZipArchive(stream,ZipArchiveMode.Read)){
                string[] hashes=new string[Names.Length];
                for(int i=0;i<Names.Length;i++){
                    string file=Names[i],target=Path.Combine(home,file);
                    string tmp=Path.Combine(home,Guid.NewGuid().ToString("N")+".tmp");
                    try{
                        archive.GetEntry(file).ExtractToFile(tmp);
                        hashes[i]=FileHash(tmp);
                        if(File.Exists(target))File.Replace(tmp,target,null);else File.Move(tmp,target);
                    }finally{if(File.Exists(tmp))File.Delete(tmp);}
                }
                File.WriteAllLines(marker,hashes);
            }
        }
    }
    Label Caption(string t,int top,int size,int height,bool bold){
        var l=new Label{Text=t,Left=31,Top=top,Width=546,Height=height,UseMnemonic=false,Font=new Font("Microsoft YaHei UI",size,bold?FontStyle.Bold:FontStyle.Regular)};
        Controls.Add(l);return l;
    }
    PreviewInstaller(){
        Text="康游智创 · 公开体验版 1.2.0";
        StartPosition=FormStartPosition.CenterScreen;AutoScaleMode=AutoScaleMode.Dpi;AutoScaleDimensions=new SizeF(96,96);
        FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;BackColor=Color.White;ForeColor=Color.FromArgb(20,47,79);
        Font=new Font("Microsoft YaHei UI",10);ClientSize=new Size(615,418);
        Caption("康游智创   /   公开体验版",23,11,31,true).ForeColor=Color.Teal;
        Caption("安装五项互动体验",62,20,52,true);
        Caption("键盘、鼠标或自动演示，无需摄像头或脑电设备。\n体验版独立运行，不读取正式版账号和训练记录。",127,10,61,false);
        Caption("选择安装位置",195,10,29,true);
        path.SetBounds(34,230,452,32);Controls.Add(path);
        var browse=new Button{Text="浏览…",Left=496,Top=227,Width=83,Height=34};Controls.Add(browse);
        preview=Caption("",275,9,53,false);
        path.TextChanged+=(s,e)=>{try{preview.Text=Resolve(path.Text);}catch(Exception ex){preview.Text=ex.Message;}};
        path.Text=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
        browse.Click+=(s,e)=>{using(var dialog=new FolderBrowserDialog{Description="选择体验版的安装目录"})if(dialog.ShowDialog(this)==DialogResult.OK)path.Text=dialog.SelectedPath;};
        Caption("仅当前用户   ·   安装后打开体验目录",351,9,40,false);
        start.Text="安装体验版";start.SetBounds(414,336,165,54);start.ForeColor=Color.White;start.BackColor=Color.FromArgb(18,100,206);start.FlatStyle=FlatStyle.Flat;
        start.Click+=(s,e)=>{try{Install(path.Text);var home=Resolve(path.Text);MessageBox.Show("已安装到 "+home+"\n双击 Kangyou-Preview.exe 进入游戏中心。",Text);Process.Start(new ProcessStartInfo(home){UseShellExecute=true});Close();}catch(Exception ex){MessageBox.Show(ex.Message,Text);}};
        Controls.Add(start);AcceptButton=start;
    }
    [STAThread]static int Main(string[] args){
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        if(args.Length==1&&args[0]=="--check"){
            try{string test=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"install-test");Install(test);Install(test);return 0;}catch(Exception){return 1;}
        }
        Application.Run(new PreviewInstaller());return 0;
    }
}