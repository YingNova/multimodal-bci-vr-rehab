using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
namespace KangyouPreview {
 internal abstract class Canvas:Form {
    protected Graphics g;
    internal static readonly Color ink=C("122D48"), muted=C("526F85"), white=Color.White, sky=C("EAF2F9"), navy=C("0D223E"), blue=C("1264CE"), mint=C("35E1C0"),gold=C("FFCE62");
    internal static readonly Color[] palette={C("147BA0"),C("6653C5"),C("B86C0F"),C("205FD3"),C("0B826F")};
    protected static Color C(string hex){return ColorTranslator.FromHtml("#"+hex);}
    protected class Hit {public Rectangle Area;public Action Run;}
    protected readonly List<Hit> zones=new List<Hit>();
    protected Point pointer=new Point(-1,-1);
    float scale=1,dx,dy;
    protected Canvas(){
       Text="康游智创  ·  公开体验版";
       StartPosition=FormStartPosition.CenterScreen;
       DoubleBuffered=true;KeyPreview=true;BackColor=navy;
       var area=Screen.PrimaryScreen.WorkingArea;
       float fit=Math.Min(1,Math.Min((area.Width-38)/1200f,(area.Height-62)/760f));
       ClientSize=new Size((int)(1200*fit),(int)(760*fit));MinimumSize=new Size(720,490);
       ResizeRedraw=true;
    }
    protected override void OnPaint(PaintEventArgs e){
       g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
       scale=Math.Min(ClientSize.Width/1200f,ClientSize.Height/760f);dx=(ClientSize.Width-scale*1200)/2;dy=(ClientSize.Height-scale*760)/2;
       g.TranslateTransform(dx,dy);g.ScaleTransform(scale,scale);g.SetClip(new Rectangle(0,0,1200,760));zones.Clear();
       Draw();
    }
    protected abstract void Draw();
    protected void TextAt(string t,int x,int y,int w,int h,int size,Color c,bool bold=false,int align=0){
       using(var font=new Font("Microsoft YaHei UI",size,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel))
       using(var brush=new SolidBrush(c))
       using(var f=new StringFormat{Alignment=(StringAlignment)align,LineAlignment=StringAlignment.Center,Trimming=StringTrimming.EllipsisCharacter,FormatFlags=StringFormatFlags.NoWrap})
           g.DrawString(t,font,brush,new RectangleF(x,y,w,h),f);
    }
    protected void Box(int x,int y,int w,int h,int radius,Color c){
       if(w<=0||h<=0)return;
       using(var b=new SolidBrush(c))using(var path=new GraphicsPath()){
          int d=Math.Min(Math.Min(w,h),radius*2);
          if(d==0){g.FillRectangle(b,x,y,w,h);return;}
          path.AddArc(x,y,d,d,180,90);path.AddArc(x+w-d,y,d,d,270,90);
          path.AddArc(x+w-d,y+h-d,d,d,0,90);path.AddArc(x,y+h-d,d,d,90,90);
          path.CloseFigure();g.FillPath(b,path);
       }
    }
    protected void Gradient(int x,int y,int w,int h,Color a,Color b,float degrees=90){
       using(var brush=new LinearGradientBrush(new Rectangle(x,y,w,h),a,b,degrees))g.FillRectangle(brush,x,y,w,h);
    }
    protected void Dot(float x,float y,float r,Color color){using(var b=new SolidBrush(color))g.FillEllipse(b,x-r,y-r,r*2,r*2);}
    protected void Circle(float x,float y,float r,Color color,float width=2){using(var p=new Pen(color,width))g.DrawEllipse(p,x-r,y-r,2*r,2*r);}
    protected void Line(float a,float b,float x,float y,Color color,float width=2){
       using(var pen=new Pen(color,width){StartCap=LineCap.Round,EndCap=LineCap.Round})g.DrawLine(pen,a,b,x,y);
    }
    protected void Polygon(Color c,params Point[] pts){using(var b=new SolidBrush(c))g.FillPolygon(b,pts);}
    protected void HitArea(int x,int y,int w,int h,Action click){zones.Add(new Hit{Area=new Rectangle(x,y,w,h),Run=click});}
    protected void Btn(string name,int x,int y,int w,int h,Color bg,Color fg,Action click,int font=18){
       HitArea(x,y,w,h,click);
       bool hover=new Rectangle(x,y,w,h).Contains(pointer);
       Box(x,y,w,h,13,bg);
       if(hover)Box(x,y,w,h,13,Color.FromArgb(30,bg.GetBrightness()>.8?blue:white));
       TextAt(name,x,y,w,h,font,fg,true,1);
    }
    protected void Starfield(int seed,int y,int h){
       var rnd=new Random(seed);
       for(int i=0;i<135;i++){
          int x=rnd.Next(1200),cy=y+rnd.Next(h);
          Dot(x,cy,i%9==0?2:1,Color.FromArgb(55+rnd.Next(135),white));
          if(i%24==0){Line(x-4,cy,x+4,cy,white,1);Line(x,cy-4,x,cy+4,white,1);}
       }
    }
    protected void Mark(int k,int x,int y,Color fg){
       if(k==0){Circle(x,y,17,fg,3);Line(x,y,x,y-11,fg,3);Line(x,y,x+10,y+3,fg,3);}
       if(k==1){using(var p=new Pen(fg,3)){g.DrawArc(p,x-17,y-17,34,34,0,130);g.DrawArc(p,x-17,y-17,34,34,180,130);}
       Line(x+11,y-14,x+10,y-21,fg,3);Line(x+11,y-14,x+3,y-11,fg,3);Line(x-11,y+14,x-3,y+11,fg,3);Line(x-11,y+14,x-10,y+21,fg,3);}
       if(k==2){Box(x-11,y-3,23,20,9,fg);for(int i=0;i<4;i++)Line(x-9+i*6,y+4,x-9+i*6,y-17+Math.Abs(i-1)*4,fg,4);Line(x-16,y,x-7,y+10,fg,5);}
       if(k==3){Line(x-20,y,x-11,y,fg,3);Line(x-11,y,x-5,y-14,fg,3);Line(x-5,y-14,x+4,y+14,fg,3);Line(x+4,y+14,x+11,y,fg,3);Line(x+11,y,x+19,y,fg,3);}
       if(k==4){for(int i=-1;i<=1;i++){Line(x-17,y+i*10-4,x,y+i*10+5,fg,3);Line(x,y+i*10+5,x+17,y+i*10-4,fg,3);}}
    }
    protected void Go(){zones.Clear();Invalidate();}
    Point Local(Point p){return new Point((int)((p.X-dx)/scale),(int)((p.Y-dy)/scale));}
    protected override void OnMouseMove(MouseEventArgs e){pointer=Local(e.Location);Cursor=zones.Exists(z=>z.Area.Contains(pointer))?Cursors.Hand:Cursors.Default;Invalidate();}
    protected override void OnMouseClick(MouseEventArgs e){if(e.Button==MouseButtons.Left)ActivatePoint(Local(e.Location));}
    internal void ActivatePoint(Point point){var zone=zones.FindLast(z=>z.Area.Contains(point));if(zone!=null)zone.Run();}
    internal void RenderTest(string path){using(var im=new Bitmap(ClientSize.Width,ClientSize.Height)){using(var img=Graphics.FromImage(im))OnPaint(new PaintEventArgs(img,ClientRectangle));if(path!=null)im.Save(path,System.Drawing.Imaging.ImageFormat.Png);}}
 }
}