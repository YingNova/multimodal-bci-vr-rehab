using System;
using System.Drawing;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Windows.Forms;
namespace KangyouPreview {
 sealed class Home:Canvas {
    int view,caseIndex,step,level=1,selected=-1;
    int[] answers=new int[10],prev=new int[5],played=new int[5];
    readonly string[] prompts={"你希望单轮的任务数量有多少？","你偏好多少种不同的目标？","你希望翻掌方向变化多频繁？","你希望看到多少个角度选项？","你偏好多少次重复练习？","你希望在一轮中切换几种场景？","你希望体验多长的游戏流程？","你喜欢多大程度的随机变化？","你希望多频繁地切换目标？","你希望本次挑战的难度如何？"};
    readonly string[] ranks={"入门","进阶","挑战","探索"};
    readonly Example[] examples=Example.All();
    Color pale=C("F2F6FA"),light=C("A5BFD7");
    bool busy;
    static readonly string[] expected={GAME_HASHES};
    static bool Verified(string f,int i){
       using(var reader=File.OpenRead(f))using(var sha=System.Security.Cryptography.SHA256.Create())
          return BitConverter.ToString(sha.ComputeHash(reader)).Replace("-","").ToLowerInvariant()==expected[i];
    }
    string status="本次体验尚无成绩";
    Home(){Text="康游智创   /   五项互动训练   ·   公开体验版";}
    int Rounds{get{return 6+level*2;}}
    void Switch(int v){view=v;Go();}
    void Play(int game){
       if(busy)return;
       string file=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,Session.Files[game]+".exe");
       if(!File.Exists(file)){MessageBox.Show("请先完整解压 APP，保留同目录的五个游戏。");return;}
       try{
          if(!Verified(file,game)){MessageBox.Show("配套游戏校验失败，请重新解压完整的公开体验版。");return;}
          busy=true;
          using(var p=Process.Start(new ProcessStartInfo(file,"--rounds "+Rounds){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(file)})){
             Hide();p.WaitForExit();
             int hits=p.ExitCode-100;
             if(hits>=0&&hits<=Rounds){played[game]=Rounds;prev[game]=hits;status=Session.Names[game]+"    "+hits+" / "+Rounds+" 次命中";}
             else status="已提前退出，这一轮不计分";
          }
       }catch(Exception){MessageBox.Show("游戏未能启动，请检查解压目录是否完整。");}
       finally{busy=false;Show();Activate();Go();}
    }
    void Header(string a,string b){
       TextAt(a,287,46,660,55,34,ink,true);TextAt(b,289,104,857,36,17,muted);
    }
    protected override void Draw(){
       Box(0,0,1200,760,0,pale);
       Gradient(0,0,240,760,navy,C("163B55"));
       Dot(50,68,23,Color.FromArgb(38,mint));Mark(3,50,68,mint);
       TextAt("康游智创",86,38,146,55,26,white,true);
       TextAt("KANGYOU    /    DEMO",31,107,196,26,14,light,true);
       Line(30,162,207,162,C("32506A"),1);
       int active=view==3?1:view;
       string[] tabs={"游戏中心","体验问卷","演示档案"};
       for(int i=0;i<3;i++){
          int j=i,y=208+78*i;
          if(j==active)Box(17,y,206,59,14,C("21517A"));
          if(j==active)Box(16,y+14,5,31,2,mint);
          Dot(45,y+30,5,j==active?mint:light);
          TextAt(tabs[j],68,y,138,59,20,j==active?white:light,true);
          HitArea(17,y,206,59,()=>Switch(j));
       }
       TextAt("公开体验版",31,586,198,40,20,mint,true);
       TextAt("模拟输入  /  离线运行",31,633,200,32,16,light);
       TextAt("不采集个人健康信息",31,665,195,32,16,light);
       TextAt("2.14.2    ·    1.2.0",31,703,195,28,14,light);
       if(view==0)Games();else if(view==2)Cases();else if(view==1)Survey();else Results();
    }
    void Games(){
       Header("游戏中心","无需连接设备。点击游戏开始，或先用 10 题偏好问卷选择挑战轮数。");
       Btn("体验问卷    →",956,49,192,53,blue,white,()=>Switch(1));
       Box(285,165,865,80,18,navy);Mark(4,331,205,mint);
       TextAt("本轮设置    "+ranks[level]+"   /   "+Rounds+" 项任务",382,173,410,62,20,white,true);
       TextAt(status,743,174,377,60,17,mint,false,2);
       for(int i=0;i<5;i++){
          int k=i,x=285+i%3*295,y=268+i/3*222;
          bool rec=i==selected;
          Box(x,y+3,275,201,20,C("E1EAF2"));Box(x,y,275,201,20,white);
          Box(x+18,y+21,53,53,15,Color.FromArgb(23,palette[k]));Mark(k,x+44,y+48,palette[k]);
          TextAt(Session.Names[k],x+82,y+14,187,41,21,ink,true);
          TextAt(Session.Scenes[k],x+84,y+48,162,26,15,palette[k]);
          TextAt(played[k]>0?"上一轮   "+prev[k]+" / "+played[k]+" 次命中":Session.Prompts[k],x+20,y+84,240,38,16,muted);
          Btn(rec?"推荐体验   →":"开始游戏   →",x+19,y+135,237,46,rec?blue:sky,rec?white:blue,()=>Play(k),17);
       }
       Box(875,490,275,201,20,C("DFF3F0"));
       TextAt("医生端预览",896,509,226,43,21,C("11594F"),true);
       TextAt("8 份模拟档案  ·  48 场记录",896,563,242,38,16,C("24675D"));
       Btn("查看趋势   →",894,625,237,46,C("14786D"),white,()=>Switch(2),17);
       TextAt("成绩仅在当前窗口内保留。关闭应用后自动清除。",286,704,853,34,15,muted);
    }
    void Answer(int a){
       answers[step++]=a;
       if(step==10){level=Math.Min(3,answers.Sum()/10);selected=new[]{0,1,2,4}[level];step=0;Switch(3);}
       else Go();
    }
    void Survey(){
       Header("体验问卷","按你喜欢的游戏方式作答。结果只改变体验轮数，不评估身体状况。");
       Box(285,169,865,509,24,white);
       TextAt("游戏偏好  /  "+(step+1)+"  /  10",334,209,610,39,20,blue,true);
       Box(334,272,765,8,4,sky);Box(334,272,765*(step+1)/10,8,4,blue);
       TextAt(prompts[step],332,312,778,69,27,ink,true);
       string[] names=step==9?new[]{"很轻松","较轻松","适中","较高","很高"}:step==2||step==8?new[]{"极少","偶尔","适中","经常","频繁"}:step==6?new[]{"很短","较短","适中","较长","很长"}:new[]{"很少","较少","适中","较多","很多"};
       for(int i=0;i<5;i++){int j=i;Btn(names[j],333+156*i,424,140,80,sky,blue,()=>Answer(j),20);}
       if(step>0)Btn("←   上一题",334,571,164,51,sky,blue,()=>{step--;Go();});
       TextAt("点击答案继续",768,568,328,49,16,muted,false,2);
    }
    void Results(){
       Box(0,0,1200,760,0,Color.FromArgb(136,navy));Box(309,107,582,546,32,white);
       for(int i=0;i<42;i++){
          int x=332+i*73%531,y=135+i*53%235;
          if(x>458&&x<736)continue;
          Line(x,y,x+5,y+(i%2==0?9:-9),palette[i%5],5);
       }
       TextAt("体验问卷完成",350,161,500,42,23,muted,true,1);
       TextAt(ranks[level],350,213,500,127,78,blue,true,1);
       TextAt("游戏偏好   /   每轮 "+Rounds+" 项任务",344,358,512,48,20,muted,false,1);
       TextAt("推荐体验    "+Session.Names[selected],346,411,508,61,25,ink,true,1);
       Btn("查看游戏    →",400,508,400,67,blue,white,()=>Switch(0),21);
       TextAt("模拟体验结果不代表临床分期",345,591,510,33,15,muted,false,1);
    }
    void Cases(){
       Header("演示档案","8 组独立模拟数据，点击编号比较六次记录。示例不包含真实患者信息。");
       var sample=examples[caseIndex];
       int k=sample.Game;
       for(int i=0;i<8;i++){
          int j=i;var p=examples[j];
          int y=169+66*j;
          Btn(p.Code+"   "+Session.Names[p.Game],285,y,284,56,j==caseIndex?blue:white,j==caseIndex?white:ink,()=>{caseIndex=j;Go();},17);
       }
       Box(590,169,560,519,24,white);
       TextAt(sample.Code+"   /   "+Session.Names[k],628,199,475,50,25,ink,true);
       TextAt(Example.Measures[k]+"    ·    成功数 / 目标数",628,258,452,41,18,muted);
       int goal=Example.Goals[k];
       for(int i=0;i<6;i++){
          int h=205*sample.Success[i]/goal,x=636+i*81;
          Box(x,358,45,205,8,sky);Box(x,563-h,45,h,8,palette[k]);
          TextAt(sample.Success[i]+"/"+goal,x-15,314,75,35,16,ink,true,1);
          TextAt("第"+(i+1)+"次",x-15,571,75,35,15,muted,false,1);
       }
       TextAt("模拟结果仅用于展示记录方式",624,618,476,40,17,muted);
    }
    void Test(string folder){
       for(int i=0;i<5;i++)if(!Verified(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,Session.Files[i]+".exe"),i))throw new Exception("game file check");
       RenderTest(Path.Combine(folder,"home.png"));
       ActivatePoint(new Point(1050,66));RenderTest(Path.Combine(folder,"quiz.png"));
       for(int j=0;j<10;j++){ActivatePoint(new Point(700,460));RenderTest(null);}
       if(view!=3||Rounds!=10)throw new Exception("quiz");
       RenderTest(Path.Combine(folder,"result.png"));
       ActivatePoint(new Point(500,530));RenderTest(null);
       ActivatePoint(new Point(960,642));RenderTest(Path.Combine(folder,"cases.png"));
       if(view!=2||examples.Length!=8||examples.Sum(p=>p.Success.Length)!=48)throw new Exception("examples");
       for(int i=0;i<8;i++){ActivatePoint(new Point(400,190+66*i));RenderTest(null);if(caseIndex!=i)throw new Exception("selection");}
    }
    [STAThread]static void Main(string[] args){
       Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
       using(var f=new Home()){
          if(args.Length==2&&args[0]=="--check"){f.Test(args[1]);return;}
          Application.Run(f);
       }
    }
 }
}