using System;
using System.IO;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using System.Globalization;
using System.Reflection;
using UnityEngine;

namespace Kangyou {
    // One assembly shared by five Mono players. Never sends images, raw EEG or account credentials.
    public sealed class Sensor : MonoBehaviour {
        const BindingFlags Flags = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
        static Sensor instance;
        readonly Dictionary<string,Component> components = new Dictionary<string,Component>();
        Dictionary<string,object> metrics;
        string folder, game;
        int seq;
        float next;
        bool demo, valid;
        Component forearmSource;
        string guidedSide, guidedGoal;
        int guidedGroup, guidedRepetition;
        float guidedFraction, guidedAt=-100f;
        void GuidedUpdate(string side,string goal,float fraction,int group,int groups,int rep,int reps,int score,float remaining,string status) {
            guidedSide=side=="右手"?"right":side=="左手"?"left":null;
            guidedGoal=goal=="旋前"?"Pronation":goal=="旋后"?"Supination":null;
            guidedGroup=group;guidedRepetition=rep;guidedFraction=fraction;guidedAt=Time.realtimeSinceStartup;
        }
        void ObserveGuidance(Component s) {
            if(forearmSource==s)return;
            forearmSource=s;
            try {
                var ev=s.GetType().GetEvent("TrainingUpdated",Flags);
                Action<string,string,float,int,int,int,int,int,float,string> cb=GuidedUpdate;
                if(ev!=null && ev.EventHandlerType==cb.GetType())ev.AddEventHandler(s,cb);
            } catch(Exception) { Debug.LogWarning("[RehabSync] Guidance event unavailable."); }
        }
        static readonly CultureInfo CI = CultureInfo.InvariantCulture;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        public static void Boot() {
            string path = Environment.GetEnvironmentVariable("KY_EVENT_DIR");
            if (instance || String.IsNullOrEmpty(path) || !Directory.Exists(path)) return;
            var node = new GameObject("Rehab session recorder");
            DontDestroyOnLoad(node);
            instance = node.AddComponent<Sensor>();
            instance.folder = path;
            instance.game = Environment.GetEnvironmentVariable("KY_GAME");
            if(instance.game=="forearm") {
                string model=Path.Combine(Application.persistentDataPath,"hand_landmarker.bytes");
                try {
                    if(!File.Exists(model)) {
                        Directory.CreateDirectory(Application.persistentDataPath);
                        File.Copy(Path.Combine(Application.streamingAssetsPath,"hand_landmarker.bytes"),model,false);
                    }
                } catch(IOException) { Debug.LogWarning("[RehabSync] Check forearm model folder."); }
            }
            instance.Write("ready");
        }
        Component Find(string name) {
            Component c;
            if (components.TryGetValue(name,out c) && c && (!(c is Behaviour) || ((Behaviour)c).isActiveAndEnabled)) return c;
            var t=Type.GetType(name+", Assembly-CSharp",false);
            c=t==null ? null : UnityEngine.Object.FindObjectOfType(t) as Component;
            if (c is Behaviour && !((Behaviour)c).isActiveAndEnabled) c=null;
            components[name]=c;
            return c;
        }
        static object Read(object target,string key) {
            if (target==null) return null;
            try {
                var t=target.GetType();
                var f=t.GetField(key,Flags);
                if(f!=null) return f.GetValue(target);
                var p=t.GetProperty(key,Flags);
                return p==null ? null : p.GetValue(target,null);
            } catch { return null; } // Can change scene during a sample.
        }
        static bool Yes(object obj,string key) { return object.Equals(Read(obj,key),true); }
        static string Text(object obj,string key) { return Convert.ToString(Read(obj,key),CI); }
        void Fields(object obj,string prefix,params string[] keys) {
            foreach(string k in keys) {
                object value=Read(obj,k);
                if(value!=null) metrics[prefix+k.TrimStart('_')]=value;
            }
        }
        void Last(object obj,string key,string prefix,params string[] keys) {
            var list=Read(obj,key) as IList;
            if(list==null) return;
            metrics[prefix+"count"]=list.Count;
            if(list.Count>0) Fields(list[list.Count-1],prefix,keys);
        }
        void Arm(Component s) {
            if (!s) return;
            object pose=Read(s,"Pose");
            demo |= Yes(pose,"keyboardPractice");
            bool left=Yes(s,"IsLeft");
            bool tracked=Yes(pose,left?"LeftValid":"RightValid");
            bool active=Text(s,"Phase")=="Training" && !Yes(s,"Paused");
            metrics["arm_tracking"]=tracked;
            metrics["arm_side"]=left?"left":"right";
            Fields(s,"arm_","Phase","Paused","Score","Total","maximumAllowedAngle","Group","Repetition","holdSeconds","angleTolerance","maximumTrunkLean","AwaitingLower");
            if (active) {
                Fields(s,"arm_","Target","Hold");
                if (tracked) {
                    Fields(s,"arm_","Angle");
                    Fields(pose,"arm_","Lean");
                    valid=true;
                }
            }
            Last(Read(s,"Report"),"attempts","arm_attempt_","arm","group","slot","target","peak","hold","elapsed","success");
        }
        void Hand(Component s) {
            if(!s)return;
            object h=Read(s,"hand");
            demo |= Yes(h,"IsKeyboardSim") || Yes(h,"KeyboardActive");
            bool tracked=Yes(h,"HandLive");
            metrics["hand_side"]=Yes(s,"_leftHandNow")?"left":"right";
            Fields(s,"hand_","CurrentFingerIndex","_grabDone","_releaseDone","_targetTimer","_failStreak","_pinchOk","_pinchMiss","_grabOk","_grabMiss","_releaseOk","_releaseMiss","_currentScore","_pinchRepDone","_actTimer","pinchHoldSeconds","grabHoldSeconds","releaseHoldSeconds","HandSideMismatch");
            Fields(h,"hand_","HandLive","IsKeyboardSim");
            if(tracked) {
                Fields(h,"hand_","HandIsLeft","OpenAmount","GrabClosed","PinchDistance","PinchHeld");
                object left=Read(h,"HandIsLeft");
                bool matched=left is bool && (bool)left==Yes(s,"_leftHandNow");
                metrics["hand_sideKnown"]=left is bool;
                valid |= matched && !Yes(s,"HandSideMismatch");
            }
        }
        void Forearm(Component s) {
            if(!s)return;
            ObserveGuidance(s);
            bool active=guidedSide!=null && guidedGoal!=null && Time.realtimeSinceStartup-guidedAt<=0.75f;
            metrics["forearm_active"]=active;
            if(active){
                metrics["forearm_targetSide"]=guidedSide;
                metrics["forearm_target"]=guidedGoal;
                metrics["forearm_holdFraction"]=guidedFraction;
                metrics["forearm_group"]=guidedGroup;
                metrics["forearm_repetition"]=guidedRepetition;
            }
            Fields(s,"forearm_","requiredHoldSeconds","guidedScore","guidedTrainingCompleted","repetitionsPerGroup","groupsPerDay");
            foreach (string side in new[]{"left","right"})
                foreach (string move in new[]{"Pronation","Supination"})
                    foreach(string result in new[]{"CorrectCount","WrongCount","NotDetectedCount"})
                        Fields(s,"forearm_",side+move+result);
            object sampleTime=Read(s,"guidedSampleTime");
            bool fresh=Yes(s,"guidedSampleValid") && sampleTime!=null && Time.time-Convert.ToSingle(sampleTime)<=0.5f;
            metrics["forearm_tracking"]=fresh;
            if(fresh) {
                Fields(s,"forearm_","guidedSampleOrientation","guidedSampleRight");
                bool matched=Yes(s,"guidedSampleRight")== (guidedSide=="right");
                metrics["forearm_sideMatches"]=active && matched;
                valid |= active && matched && Text(s,"guidedSampleOrientation")!="Unknown";
            }
        }
        void Brain() {
            var router=Find("BrainwaveRouter");
            var b=Find("HNNKBridge");
            var s=Find("TrainingSession");
            if(!router && !s && !b) return;
            demo |= Yes(s,"Practice");
            bool live=Yes(b,"IsConnected") && Yes(router,"BciActive") && Yes(router,"signalOk");
            bool att=live && Yes(router,"HasFreshAttention");
            bool gyro=live && Yes(router,"HasFreshGyroscope") && Yes(b,"GyroCalibrated");
            Fields(b,"bci_","IsConnected","GyroCalibrated");
            Fields(router,"bci_","BciActive","signalOk");
            metrics["bci_attention_valid"]=att;
            metrics["bci_gyro_valid"]=gyro;
            if(att) Fields(b,"bci_","Attention");
            if(gyro) Fields(router,"bci_","BankDegrees");
            Fields(s,"bci_","State","Task","MotionPaused","LiveInputReady","TargetElapsed","SuccessfulBrakes");
            if(gyro) Fields(s,"bci_","LastAngularSpeed");
            var rec=Read(s,"Record");
            demo |= Yes(rec,"keyboardPractice");
            Fields(rec,"bci_","activeSeconds","focusedSeconds","offCueDoubleBlinks","rejectedBlinkIntervals","gamePoints","completed");
            Fields(Read(s,"settings"),"bci_","attentionThreshold","requiredAngle","maximumAngularSpeed");
            Last(rec,"headAttempts","head_","left","ring","peakAngle","peakAngularSpeed","duration","success","completionSeconds");
            Last(rec,"brakeAttempts","brake_","responseSeconds","success");
            if(game=="brain")valid |= att && gyro && Text(s,"State")=="Running" && !Yes(s,"MotionPaused");
            else if(game=="fusion") {
                string step=Text(Find("SpringFlow"),"Step");
                valid |= (att || gyro) && (step=="Stars" || step=="Meadow" || step=="Sea");
            }
        }
        void Capture() {
            metrics=new Dictionary<string,object>(); demo=false; valid=false;
            if(game=="arm") Arm(Find("SkyClock.ClockSession"));
            if(game=="forearm") Forearm(Find("GameLogic"));
            if(game=="hand") Hand(Find("StarlightRehab.GameLogic"));
            if(game=="brain") Brain();
            if(game=="fusion") {
                var flow=Find("SpringFlow");
                demo=Yes(flow,"Practice");
                Fields(flow,"fusion_","Step","Round","SeasonIndex","SelectedTest","IsSingleTest");
                Arm(Find("SkyClock.ClockSession"));
                Hand(Find("StarlightRehab.GameLogic"));
                var wrist=Find("SpringForearm");
                if(wrist) {
                    Fields(wrist,"wrist_","PhysicalLeft","stage","held","visible","Progress","Completed");
                    object handLeft=Read(Read(wrist,"hand"),"HandIsLeft");
                    bool correct=handLeft is bool && (bool)handLeft==Yes(wrist,"PhysicalLeft");
                    metrics["wrist_sideMatches"]=correct;
                    valid |= Yes(wrist,"visible") && correct && !Yes(wrist,"Completed");
                }
                Fields(Find("SpringFlight"),"flight_","leftDone","rightDone","seconds","accepted","docking");
                Brain();
            }
        }
        static string Json(object value) {
            if(value==null)return "null";
            if(value is bool)return (bool)value?"true":"false";
            if(value is string || value is Enum) {
                var s=new StringBuilder("\"");
                foreach(char c in value.ToString()) {
                    if(c=='"' || c=='\\')s.Append('\\');
                    if(c<' ')s.Append("\\u"+((int)c).ToString("X4"));
                    else s.Append(c);
                }
                return s.Append('"').ToString();
            }
            if(value is IDictionary) {
                var items=new List<string>();
                foreach(DictionaryEntry entry in (IDictionary)value)items.Add(Json(entry.Key)+":"+Json(entry.Value));
                return "{"+String.Join(",",items.ToArray())+"}";
            }
            if(value is Array) {
                var items=new List<string>();
                foreach(var item in (Array)value) items.Add(Json(item));
                return "["+String.Join(",",items.ToArray())+"]";
            }
            if(!value.GetType().IsPrimitive)return "null";
            double n=Convert.ToDouble(value,CI);
            if(Double.IsNaN(n)||Double.IsInfinity(n))return "null";
            return n.ToString("0.####",CI);
        }
        void Write(string kind) {
            try {
                if(kind=="ready") { metrics=new Dictionary<string,object>();valid=false;demo=false; }
                else Capture();
                int id=++seq;
                var row=new Dictionary<string,object>{
                    {"seq",id},{"event",kind},{"game",game},{"elapsed_ms",(long)(Time.realtimeSinceStartup*1000)},
                    {"captured_utc",DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm:ss.fff",CI)},
                    {"practice",demo},{"signal_valid",valid&&!demo},{"metrics",metrics}};
                string path=Path.Combine(folder,id.ToString("D10")+".json");
                File.WriteAllText(path+".part",Json(row),new UTF8Encoding(false));
                File.Move(path+".part",path);
            } catch(Exception ex) { Debug.LogWarning("[RehabSync] "+ex.GetType().Name+" "+ex.Message); }
        }
        void Update() {
            float now=Time.realtimeSinceStartup;
            if(now<next)return;
            next=now+0.5f;
            Write("sample");
        }
        void OnApplicationQuit(){ Write("exit"); }
    }
}
