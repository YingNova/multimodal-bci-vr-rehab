// =============================================================================
//  HNNKBridge.cs — HybridBCI(华南脑控)科创平台 <-> Unity 实时桥接
// -----------------------------------------------------------------------------
//  对接平台: HNNKTechPlatform (HybridBCI 科研科创与产业赋能平台, 基础篇)
//  通信方式: TCP 客户端连接平台 IPC 服务器 (默认 127.0.0.1:8000)
//  帧格式:   [4字节大端长度][UTF-8 JSON]
//
//  在线模式数据流 (多模态综合控制模块, 通过 ipc_algorithm_test 推送):
//    attention  —— 每 1 秒一次, 0~100 整数
//    blink      —— 事件式, 眨眼瞬间 data="1" (平时不推送)
//    gyroscope  —— 每 40ms 一次, data 内含 focus_x/focus_y(屏幕全局像素坐标),
//                  focus_area_*(焦点活动区域) 和 gyroscope_x/y/z(偏航/俯仰/翻滚角度)
//
//  使用方法:
//    1. 场景中新建空物体, 挂上本脚本 (全局单例, HNNKBridge.Instance 访问)
//    2. Inspector 里填平台 IP/端口 (本机默认 127.0.0.1 / 8000)
//    3. 游戏脚本订阅事件:
//         HNNKBridge.Instance.OnAttention += v => speed = Mathf.Lerp(minV, maxV, v/100f);
//         HNNKBridge.Instance.OnBlink     += () => ball.GetComponent<Renderer>().material.color = Color.green;
//         HNNKBridge.Instance.OnDoubleBlink += ToggleEngine;
//         HNNKBridge.Instance.OnGyroscope += g => steer = g.yawDelta;   // 校准后的偏航增量
//    4. JSON 解析依赖 Newtonsoft Json.NET:
//       Window > Package Manager > + > "Add package by name" > com.unity.nuget.newtonsoft-json
//       (result_args.data 类型随 algorithm_name 变化, Unity 自带 JsonUtility 解析不了)
//
//  联调顺序: 先连 HNNKMockServer.py(免头环) 调通游戏逻辑, 再连真平台。
// =============================================================================

using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using Newtonsoft.Json.Linq;
using UnityEngine;

public class HNNKBridge : MonoBehaviour
{
    // ---------------- Inspector 配置 ----------------
    [Header("平台连接")]
    public string serverIp = "127.0.0.1";
    public int serverPort = 8000;
    [Tooltip("断线后自动重连间隔(秒), 0 = 不自动重连")]
    public float reconnectInterval = 3f;

    [Header("眨眼判定")]
    [Tooltip("两次眨眼间隔小于该毫秒数判定为双眨眼")]
    public float doubleBlinkWindowMs = 700f;

    [Header("注意力平滑")]
    [Tooltip("1Hz 的注意力值向目标值插值的速度")]
    public float attentionSmoothFactor = 3f;

    // ---------------- 运行时状态 ----------------
    public static HNNKBridge Instance { get; private set; }

    public bool IsConnected { get; private set; }

    /// <summary>注意力原始值 0~100 (每秒更新一次)</summary>
    public int Attention { get; private set; }

    /// <summary>注意力平滑值 0~100 (每帧向 Attention 插值, 适合连续驱动速度)</summary>
    public float SmoothedAttention { get; private set; }

    /// <summary>最近一次陀螺仪样本 (校准后)</summary>
    public GyroSample Gyro { get; private set; }

    /// <summary>陀螺仪零点是否已校准 (调用 CalibrateGyro() 设置)</summary>
    public bool GyroCalibrated { get; private set; }

    // ---------------- 事件 ----------------
    /// <summary>注意力更新 (int, 0~100, 每 1 秒)</summary>
    public event Action<int> OnAttention;

    /// <summary>检测到一次眨眼 (单眨眼)</summary>
    public event Action OnBlink;

    /// <summary>双眨眼 (doubleBlinkWindowMs 内连续两次眨眼)</summary>
    public event Action OnDoubleBlink;

    /// <summary>陀螺仪样本 (每 40ms, 含原始角度/校准增量/屏幕焦点坐标)</summary>
    public event Action<GyroSample> OnGyroscope;

    /// <summary>连接/断开 (bool = 已连接)</summary>
    public event Action<bool> OnConnectionChanged;

    /// <summary>收到无法识别的消息时触发 (调试用)</summary>
    public event Action<string> OnUnknownMessage;

    // ---------------- 陀螺仪样本 ----------------
    public struct GyroSample
    {
        public double yaw;        // gyroscope_x 偏航角(原始)
        public double pitch;      // gyroscope_y 俯仰角(原始)
        public double roll;       // gyroscope_z 翻滚角(原始)
        public double yawDelta;   // 相对零点的偏航增量 (推荐用它做转向)
        public double pitchDelta; // 相对零点的俯仰增量 (推荐用它做俯仰/前进后退)
        public double rollDelta;  // 相对零点的翻滚增量
        public double focusX;     // 陀螺仪焦点的屏幕全局像素坐标
        public double focusY;
        public double focusAreaX; // 焦点活动区域 (屏幕像素)
        public double focusAreaY;
        public double focusAreaW;
        public double focusAreaH;
        public double timestampSec;
    }

    // ---------------- 内部实现 ----------------
    private TcpClient _client;
    private Thread _rxThread;
    private CancellationTokenSource _cts;
    private readonly ConcurrentQueue<string> _jsonQueue = new ConcurrentQueue<string>();
    private readonly ConcurrentQueue<bool> _connQueue = new ConcurrentQueue<bool>();
    private readonly Queue<double> _blinkTimes = new Queue<double>();
    private bool _hasGyroSample;
    private double _gyroBaseYaw, _gyroBasePitch, _gyroBaseRoll;
    private float _reconnectTimer;
    private bool _wantConnect = true; // Start 后自动开始连接

    private void Awake()
    {
        if (Instance != null && Instance != this) { Destroy(gameObject); return; }
        Instance = this;
        DontDestroyOnLoad(gameObject);
    }

    private void Start() => Connect();

    private void Update()
    {
        // 注意力平滑 (1Hz 数据 -> 连续变化)
        SmoothedAttention = Mathf.Lerp(SmoothedAttention, Attention,
            Time.deltaTime * attentionSmoothFactor);

        // 主线程消费后台线程收到的 JSON / 连接状态
        while (_connQueue.TryDequeue(out bool connected))
        {
            IsConnected = connected;
            OnConnectionChanged?.Invoke(connected);
        }
        while (_jsonQueue.TryDequeue(out string json))
            HandleMessage(json);

        // 断线自动重连
        if (!IsConnected && _wantConnect && reconnectInterval > 0f)
        {
            _reconnectTimer += Time.deltaTime;
            if (_reconnectTimer >= reconnectInterval)
            {
                _reconnectTimer = 0f;
                Connect();
            }
        }
    }

    private void OnDestroy()
    {
        _wantConnect = false;
        _cts?.Cancel();
        try { _client?.Close(); } catch { }
        if (Instance == this) Instance = null;
    }

    private void OnApplicationQuit() => OnDestroy();

    // ---------------- 连接管理 ----------------

    [ContextMenu("Connect")]
    public void Connect()
    {
        Disconnect();
        _cts = new CancellationTokenSource();
        var token = _cts.Token;
        _rxThread = new Thread(() => RxLoop(serverIp, serverPort, token))
        { IsBackground = true, Name = "HNNKBridge-RX" };
        _rxThread.Start();
    }

    [ContextMenu("Disconnect")]
    public void Disconnect()
    {
        _cts?.Cancel();
        try { _client?.Close(); } catch { }
        _client = null;
        SetConnected(false);
    }

    private void RxLoop(string ip, int port, CancellationToken token)
    {
        try
        {
            _client = new TcpClient();
            _client.NoDelay = true; // 关闭 Nagle, 避免陀螺仪 40ms 数据被攒包
            var ar = _client.BeginConnect(ip, port, null, null);
            if (!ar.AsyncWaitHandle.WaitOne(5000)) throw new TimeoutException("connect timeout");
            _client.EndConnect(ar);
        }
        catch (Exception e)
        {
            Debug.Log($"[HNNKBridge] 连接失败 {ip}:{port} -> {e.Message}");
            try { _client?.Close(); } catch { }
            _client = null;
            return; // Update 里的重连计时器会再试
        }

        SetConnected(true);
        Debug.Log($"[HNNKBridge] 已连接平台 {ip}:{port}");

        // 拆帧: [4字节大端 payload 长度][payload]
        var buffer = new List<byte>(8 * 1024);
        var chunk = new byte[8 * 1024];
        var stream = _client.GetStream();
        try
        {
            while (!token.IsCancellationRequested)
            {
                int n = stream.Read(chunk, 0, chunk.Length);
                if (n <= 0) break; // 服务器断开
                for (int i = 0; i < n; i++) buffer.Add(chunk[i]);

                while (buffer.Count >= 4)
                {
                    int len = (buffer[0] << 24) | (buffer[1] << 16) | (buffer[2] << 8) | buffer[3];
                    if (buffer.Count < 4 + len) break; // 半包, 等下一批
                    var payload = new byte[len];
                    buffer.CopyTo(4, payload, 0, len);
                    buffer.RemoveRange(0, 4 + len);   // 处理粘包
                    _jsonQueue.Enqueue(Encoding.UTF8.GetString(payload));
                }
            }
        }
        catch (Exception e)
        {
            if (!token.IsCancellationRequested)
                Debug.Log($"[HNNKBridge] 连接中断: {e.Message}");
        }
        finally
        {
            try { _client?.Close(); } catch { }
            _client = null;
            SetConnected(false);
        }
    }

    private void SetConnected(bool v)
    {
        _connQueue.Enqueue(v); // 后台线程只入队, Update 里主线程派发
    }

    // 发送 JSON 给平台 (帧格式同上)。基础篇一般不用发, 留作扩展 (打标等)。
    public void SendJson(string json)
    {
        var c = _client;
        if (c == null || !c.Connected) return;
        var payload = Encoding.UTF8.GetBytes(json);
        var frame = new byte[4 + payload.Length];
        frame[0] = (byte)(payload.Length >> 24);
        frame[1] = (byte)(payload.Length >> 16);
        frame[2] = (byte)(payload.Length >> 8);
        frame[3] = (byte)(payload.Length);
        Array.Copy(payload, 0, frame, 4, payload.Length);
        try { c.GetStream().Write(frame, 0, frame.Length); } catch { }
    }

    // ---------------- 消息解析 ----------------

    private void HandleMessage(string json)
    {
        JObject root;
        try { root = JObject.Parse(json); }
        catch
        {
            Debug.LogWarning($"[HNNKBridge] JSON 解析失败: {json}");
            return;
        }

        string msg = root.Value<string>("msg");
        switch (msg)
        {
            case "ipc_algorithm_test":
                HandleAlgorithmTest(root);
                break;

            case "ipc_user_info":
                // 连接后平台自动下发; 分屏布局(layout_type=1)才需要回传窗口句柄,
                // Unity 建议用默认布局(独立窗口), 忽略即可
                break;

            case "ipc_set_visible":
                // 平台要求显示/隐藏主窗口 (visible 字段)
                break;

            case "ipc_exit":
                Application.Quit();
                break;

            default:
                OnUnknownMessage?.Invoke(json);
                break;
        }
    }

    private void HandleAlgorithmTest(JObject root)
    {
        string algorithm = root.Value<string>("algorithm_name");
        var resultArgs = root["result_args"] as JObject;
        if (resultArgs == null) return;
        JToken dataTok = resultArgs["data"];

        switch (algorithm)
        {
            case "attention":
            {
                // data 为数字 0~100
                int v = dataTok != null ? (int)Math.Round(dataTok.ToObject<double>()) : 0;
                Attention = Mathf.Clamp(v, 0, 100);
                OnAttention?.Invoke(Attention);
                break;
            }
            case "blink":
            {
                // data 为字符串 "1" (仅眨眼瞬间推送一次)
                HandleBlink();
                break;
            }
            case "gyroscope":
            {
                // data 为对象: focus_x/focus_y, focus_area_*, gyroscope_x/y/z
                var d = dataTok as JObject;
                if (d == null) return;
                var g = new GyroSample
                {
                    yaw = d.Value<double?>("gyroscope_x") ?? 0,
                    pitch = d.Value<double?>("gyroscope_y") ?? 0,
                    roll = d.Value<double?>("gyroscope_z") ?? 0,
                    focusX = d.Value<double?>("focus_x") ?? 0,
                    focusY = d.Value<double?>("focus_y") ?? 0,
                    focusAreaX = d.Value<double?>("focus_area_x") ?? 0,
                    focusAreaY = d.Value<double?>("focus_area_y") ?? 0,
                    focusAreaW = d.Value<double?>("focus_area_width") ?? 0,
                    focusAreaH = d.Value<double?>("focus_area_height") ?? 0,
                    timestampSec = Time.realtimeSinceStartupAsDouble
                };
                if (GyroCalibrated)
                {
                    g.yawDelta = g.yaw - _gyroBaseYaw;
                    g.pitchDelta = g.pitch - _gyroBasePitch;
                    g.rollDelta = g.roll - _gyroBaseRoll;
                }
                Gyro = g;
                _hasGyroSample = true;
                OnGyroscope?.Invoke(g);
                break;
            }
            default:
                OnUnknownMessage?.Invoke(root.ToString(Newtonsoft.Json.Formatting.None));
                break;
        }
    }

    private void HandleBlink()
    {
        OnBlink?.Invoke();

        // 双眨眼判定: 与官方虚拟小车一致 —— 窗口期内第二次眨眼触发
        double now = Time.realtimeSinceStartupAsDouble * 1000.0;
        while (_blinkTimes.Count > 0 && now - _blinkTimes.Peek() > doubleBlinkWindowMs)
            _blinkTimes.Dequeue();

        if (_blinkTimes.Count > 0)
        {
            _blinkTimes.Clear();
            OnDoubleBlink?.Invoke();
        }
        else
        {
            _blinkTimes.Enqueue(now);
        }
    }

    // ---------------- 校准 ----------------

    /// <summary>
    /// 以当前头部姿态为零点 (正式开始游戏/进入关卡时调用一次)。
    /// 之后用 Gyro.yawDelta / pitchDelta / rollDelta 做相对控制。
    /// </summary>
    [ContextMenu("CalibrateGyro")]
    public void CalibrateGyro()
    {
        if (!_hasGyroSample)
        {
            Debug.LogWarning("[HNNKBridge] 还没收到陀螺仪数据, 无法校准 (先连上平台并开始在线模式)");
            return;
        }
        _gyroBaseYaw = Gyro.yaw;
        _gyroBasePitch = Gyro.pitch;
        _gyroBaseRoll = Gyro.roll;
        GyroCalibrated = true;
        Debug.Log($"[HNNKBridge] 陀螺仪零点已校准 yaw={_gyroBaseYaw:F1} pitch={_gyroBasePitch:F1}");
    }
}
