using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
namespace KangyouPreview {
 sealed class GameWindow:Canvas {
    const int game=GAME_ID;
    Session run;
    Timer timer=new Timer{Interval=40};
    int ticks=0,hold=0,rounds;
    bool autoplay,fromApp;
    static Color cloud=C("ACCDE4"), deep=C("142F52");
    GameWindow(int count,bool embedded){
       fromApp=embedded;rounds=count;
       Text="康游智创  /  "+Session.Names[game]+"  ·  模拟体验";
       Restart();
       timer.Tick+=(s,e)=>Step();timer.Start();
    }
    void Restart(){run=new Session(game,rounds,Environment.TickCount);hold=ticks=0;autoplay=false;Go();}
    void Step(){
       if(run.Finished)return;
       ticks++;
       if(hold>0){if(--hold==0){run.Advance();Go();ticks=0;}}
       else if(autoplay&&ticks>=36)Choose(run.Target);
       Invalidate();
    }
    void Choose(int i){if(!run.Finished&&hold==0&&i>=0&&i<run.Choices.Length){run.Pick(i);hold=21;Go();}}
    void Toggle(){autoplay=!autoplay;ticks=0;Invalidate();}
    protected override void OnKeyDown(KeyEventArgs e){
       int i=e.KeyValue;
       if(i>=49&&i<=52)Choose(i-49);
       if(i>=97&&i<=100)Choose(i-97);
       if(e.KeyCode==Keys.Space&&!run.Finished)Toggle();
       if(e.KeyCode==Keys.R&&run.Finished)Restart();
       if(e.KeyCode==Keys.Escape)Close();
    }
    void Clock(int target){
       const int x=600,y=363;
       Dot(x,y,186,Color.FromArgb(115,navy));Circle(x,y,187,Color.FromArgb(145,mint),2);
       for(int i=0;i<60;i++){
          double a=(i*6-90)*Math.PI/180;float c=(float)Math.Cos(a),s=(float)Math.Sin(a);
          int len=i%5==0?17:6;
          Line(x+176*c,y+176*s,x+(176-len)*c,y+(176-len)*s,i%5==0?mint:cloud,2);
          if(i%5==0)TextAt(i==0?"12":(i/5).ToString(),x+(int)(142*c)-24,y+(int)(142*s)-14,48,28,21,white,true,1);
       }
       double rad=(90-30*(target+1))*Math.PI/180;
       float ex=x+(float)Math.Cos(rad)*101,ey=y+(float)Math.Sin(rad)*101;
       Line(x,y,ex,ey,gold,7);Dot(x,y,10,white);Dot(ex,ey,8,gold);Circle(ex,ey,15,gold,2);
       TextAt("从 6 点向右抬起",763,246,258,36,18,cloud,false,1);
       TextAt(Session.Answers[0][target],790,285,202,88,60,gold,true,1);
    }
    void Rotation(int target){
       int x=600,y=353;
       for(int i=0;i<3;i++)Circle(x,y,135+i*22,Color.FromArgb(80-i*25,cloud),2);
       using(var p=new Pen(mint,11)){p.EndCap=System.Drawing.Drawing2D.LineCap.ArrowAnchor;g.DrawArc(p,435,188,330,330,target==0?150:30,target==0?235:-235);}
       Dot(x,y,118,deep);
       Mark(2,x,y-43,mint);
       TextAt(Session.Answers[1][target],435,333,330,74,52,white,true,1);
       TextAt(target==0?"掌心向下":"掌心向上",435,402,330,32,18,cloud,false,1);
    }
    void Fingers(int target){
       int[] heights={126,173,153,110};
       Polygon(C("163E61"),new Point(0,485),new Point(180,415),new Point(350,490),new Point(860,500),new Point(1140,406),new Point(1200,456),new Point(1200,555),new Point(0,555));
       for(int i=0;i<4;i++){
          int x=348+168*i,y=413-heights[i];
          Color tint=i==target?gold:cloud;
          if(i==target){Dot(x,y,62,Color.FromArgb(22,gold));Dot(x,y,48,Color.FromArgb(40,gold));}
          Box(x-35,y,70,heights[i],24,C("275476"));
          Box(x-43,y-12,86,20,10,tint);Dot(x,y-22,14,tint);
          TextAt((i+1).ToString(),x-34,y+28,68,62,36,tint,true,1);
          TextAt(Session.Answers[2][i],x-82,428,164,45,24,tint,true,1);
       }
       TextAt("点亮 "+Session.Answers[2][target]+" 对应的灯塔",350,488,500,47,24,white,true,1);
    }
    void Flight(int target){
       for(int i=-2;i<=2;i++)Line(600+24*i,239,600+272*i,553,Color.FromArgb(100,cloud),2);
       for(int i=0;i<12;i++){
          double f=Math.Pow(((i+((ticks%22)/22.0))/12),2);float w=(float)(48+496*f);
          Line(600-w,239+(float)(314*f),600+w,239+(float)(314*f),Color.FromArgb(72,mint),2);
       }
       int x=600+(target-1)*245;
       Dot(x,376,86,Color.FromArgb(60,mint));Circle(x,376,87,mint,8);Circle(x,376,98,Color.FromArgb(95,mint),2);
       TextAt(Session.Answers[3][target],x-90,344,180,60,28,white,true,1);
       int px=run.Choice<0?600:600+(run.Choice-1)*245;
       Polygon(white,new Point(px,465),new Point(px-56,518),new Point(px,508),new Point(px+56,518));
       Polygon(gold,new Point(px,486),new Point(px-14,512),new Point(px,543),new Point(px+14,512));
    }
    protected override void Draw(){
       Gradient(0,0,1200,760,navy,C("1D5883"));Starfield(107,85,477);
       Box(0,0,1200,84,0,Color.FromArgb(200,navy));Mark(game,54,41,mint);
       TextAt(Session.Names[game],94,13,390,55,26,white,true);
       TextAt("模拟输入   /   无需摄像头或头环",480,22,420,40,17,cloud);
       Btn("退出  Esc",1024,19,143,46,deep,white,Close,16);
       if(run.Finished){
          TextAt("本轮挑战完成",200,182,800,75,35,white,true,1);
          TextAt(run.Hits+" / "+run.Count,200,264,800,126,88,mint,true,1);
          TextAt("模拟操作命中次数   ·   仅供体验",200,403,800,50,21,cloud,false,1);
          Btn("再来一轮  R",354,518,226,63,mint,navy,Restart);
          Btn(fromApp?"返回体验中心":"结束体验",615,518,226,63,deep,white,Close);
          return;
       }
       int k=run.Scene;
       TextAt(Session.Scenes[k]+"   /   "+Session.Prompts[k],180,99,840,57,28,white,true,1);
       if(k==0)Clock(run.Target);else if(k==1)Rotation(run.Target);else if(k==2)Fingers(run.Target);else Flight(run.Target);
       Box(38,130,154,110,20,Color.FromArgb(180,navy));
       TextAt("当前任务",38,142,154,30,16,cloud,false,1);
       TextAt((run.Index+1)+" / "+run.Count,38,172,154,55,29,white,true,1);
       TextAt("命中  "+run.Hits,38,255,154,40,21,mint,true,1);
       Box(0,567,1200,193,0,navy);Box(0,567,1200*(run.Index+(hold>0?1:0))/run.Count,5,0,mint);
       string label=hold==0?"点击按钮，或按对应数字键":run.Choice==run.Target?"命中！":"目标为 "+run.Choices[run.Target];
       TextAt(label,50,592,1100,41,22,hold==0?white:run.Choice==run.Target?mint:gold,true,1);
       int n=run.Choices.Length;
       for(int j=0;j<n;j++){
          int i=j;
          Color c=hold>0&&i==run.Target?mint:run.Choice==i?gold:deep;
          Btn((i+1)+"    "+run.Choices[i],600-104*n+208*i,656,190,63,c,c==deep?white:navy,()=>Choose(i),21);
       }
       Btn(autoplay?"停止演示":"自动演示",997,592,160,44,deep,mint,Toggle,16);
    }
    void Test(string dir){
        RenderTest(Path.Combine(dir,Session.Files[game]+".png"));
        while(!run.Finished){
           int q=run.Target;Choose(q);Choose(q);for(int t=0;t<21;t++)Step();
           RenderTest(null);
        }
        if(run.Hits!=rounds)throw new Exception();
        Restart();Toggle();for(int j=0;j<rounds*60;j++)Step();
        if(!run.Finished||run.Hits!=rounds)throw new Exception();
    }
    [STAThread] static int Main(string[] args){
       Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
       bool embedded=args.Length==2&&args[0]=="--rounds";
       int count=8;
       if(embedded&&(!int.TryParse(args[1],out count)||count<4||count>12))count=8;
       using(var f=new GameWindow(count,embedded)){
          if(args.Length==2&&args[0]=="--check"){f.Test(args[1]);return 0;}
          Application.Run(f);
          return embedded&&f.run.Finished?100+f.run.Hits:0;
       }
    }
 }
}