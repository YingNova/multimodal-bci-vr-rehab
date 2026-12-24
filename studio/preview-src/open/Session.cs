using System;
using System.Linq;
namespace KangyouPreview {
    // All prompts and answers below are synthetic. No sensor or medical data is used.
    internal sealed class Session {
        internal static readonly string[] Names={"大臂时钟","前臂旋前旋后","对指康复","注意力与头动","多模态融合"};
        internal static readonly string[] Files={"SkyClock","Forearm","Fingers","Flight","Fusion"};
        internal static readonly string[] Scenes={"天空时钟","旋转舞台","指尖灯塔","星空航行","四季接力"};
        internal static readonly string[] Prompts={"选择钟面亮起的角度","按提示模拟翻掌方向","点亮指定指尖","选择光环所在的航道","轮流完成四种任务"};
        internal static readonly string[][] Answers={
            new[]{"30°","60°","90°","120°"},new[]{"旋前","旋后"},
            new[]{"食指","中指","无名指","小指"},new[]{"左航道","中航道","右航道"}};
        internal readonly int Game,Count;
        internal int Index, Hits, Choice=-1;
        readonly int[] sequence;
        internal Session(int game,int count,int seed){
            Game=game;Count=count;sequence=new int[count];
            var rng=new Random(seed);
            for(int i=0;i<count;i++){
                int options=Answers[game==4?i%4:game].Length;
                sequence[i]=rng.Next(options);
                if(game!=4&&i!=0&&sequence[i]==sequence[i-1])
                    sequence[i]=(sequence[i]+1)%options;
            }
        }
        internal bool Finished {get{return Index>=Count;}}
        internal int Scene {get{return Game==4?Index%4:Game;}}
        internal int Target {get{return sequence[Index];}}
        internal string[] Choices {get{return Answers[Scene];}}
        internal void Pick(int option){
            if(Finished||Choice!=-1||option<0||option>=Choices.Length)return;
            Choice=option;
            if(option==Target)Hits++;
        }
        internal void Advance(){if(Choice>=0&&!Finished){Index++;Choice=-1;}}
    }
    internal sealed class Example {
        internal int Id, Game;
        internal int[] Success;
        internal string Code {get{return "DEMO-"+(Id+1).ToString("00");}}
        internal static readonly int[] Goals={12,20,12,10,4};
        internal static readonly string[] Measures={"目标角度保持","翻掌方向正确","对指与握放","成功穿环","完成联合环节"};
        internal static Example[] All(){
            return Enumerable.Range(0,8).Select(i=>{
                int g=i%5;
                return new Example{Id=i,Game=g,Success=Enumerable.Range(0,6).Select(j=>
                   Math.Min(Goals[g],(int)Math.Round(Goals[g]*(0.45+0.065*j+0.04*(i%3)+0.09*Math.Sin(3*j+i))))).ToArray()};
            }).ToArray();
        }
    }
}