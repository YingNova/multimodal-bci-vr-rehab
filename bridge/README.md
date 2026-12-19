# UnityBCIBridge —— HybridBCI(华南脑控)平台 ↔ Unity 实时控制桥

本目录提供三样东西，解决"平台多模态数据实时控制 Unity 游戏物体"和"不戴头环也能调试"两个问题：

| 文件 | 用途 |
|---|---|
| `HNNKBridge.cs` | Unity 端 TCP 客户端（挂到场景即用），订阅注意力/眨眼/头动事件 |
| `HNNKMockServer.py` | 平台模拟服务器（免头环、免导电膏调试 Unity 游戏） |
| `README.md` | 本文档：完整操作流程 |

---

## 一、先弄清数据链路（重要）

```
脑电头环(蓝牙) ─► 科创平台 HNNKTechPlatform.exe ──TCP 8000──► 你的 Unity 程序(执行器)
                  (算法跑在平台里)                [4字节大端长度+JSON]
```

- 平台是 **TCP 服务器**（默认监听 `127.0.0.1:8000`），Unity 是 **客户端**，主动连接。
- 多模态综合控制模块的在线模式是**真·实时流**，每个值算出来立刻推送：
  - **注意力**：每 1 秒 1 个 0~100 整数（`algorithm_name="attention"`）
  - **眨眼**：事件式，眨眼瞬间发一次 `data="1"`，平时不发声（`"blink"`）
  - **头动**：每 40ms（25Hz）一组数据（`"gyroscope"`），含 3 个姿态角 + 屏幕焦点坐标
- "一轮结束才给数据"的是 P300/SSVEP/MI 这类模块（每试次出 1 个指令），多模态模块没有轮的概念。
- 原始脑电波流（`ipc_device_data`）是高阶篇功能，基础篇拿不到；控制游戏用算法输出就够了。

## 二、平台侧操作（一次性配置）

1. 登录平台 → 选机构（脑机接口大赛 + 你的赛题）→ 基础篇。
2. 顶栏头环图标 → 设备管理 → 开头环电源 → 连接指引 → 刷新 → 双击与头环内侧编号一致的蓝牙设备。
   （5 通道头环：有发区 4 个电极注导电膏；单通道头环免导电膏）
3. 左侧"基础开发" → **多模态综合控制** → **自定义系统** → **新增**：
   - 勾选 **注意力** + **眨眼**（算法选 `blink_SubjectIndependent` 通用模型，**免校准**）+ **头动**
   - 屏幕坐标灵敏度 X/Y：默认 8
   - **端口设置**：`127.0.0.1` / `8000`，保存
   - **系统执行路径文件**：指向打包后的 Unity exe（开发阶段可不配，手动启动 Unity 即可，只弹提示不影响功能）
4. 确定 → **进入** → 布局选 **默认布局**（Unity 独立窗口；分屏布局需回传窗口句柄，没必要）
5. 范式详情页 → 模式切换 → **在线模式** → **开始**。
6. （每次实验前）若头动控制漂移，点平台上的"陀螺仪校准"；Unity 侧在开始游戏时调一次 `CalibrateGyro()`。

你的自定义范式存在 `package20260824151614/module/multimodal/config/4681.json`，
`terminalFilePath` 字段就是 Unity exe 的注册路径（你已注册过 `E:/2CompetitionFiles/finalunity/brain/BrainRehab2.exe`）。

## 三、Unity 侧接入

1. 把 `HNNKBridge.cs` 放进工程 `Assets/`（建议 `Assets/Scripts/`）。
2. 安装 JSON 依赖：Package Manager → + → Add package by name → `com.unity.nuget.newtonsoft-json`。
   （`result_args.data` 的类型随算法变：数字/字符串/对象，`JsonUtility` 处理不了）
3. 空物体挂 `HNNKBridge`，Inspector 里 IP=`127.0.0.1`、Port=`8000`。
4. 游戏脚本订阅事件（参照官方"虚拟小车"案例的交互设计）：

```csharp
void Start()
{
    var b = HNNKBridge.Instance;
    b.OnAttention   += v => Debug.Log($"注意力 {v}");                 // 1Hz, 0~100
    b.OnBlink       += () => ball.color = Color.green;                // 单眨眼
    b.OnDoubleBlink += ToggleEngine;                                  // 双眨眼=启停
    b.OnGyroscope   += g => steer = (float)g.yawDelta / 30f;          // 25Hz, 校准后偏航角
}

void Update()
{
    // 注意力 1Hz 太稀, 用平滑值连续驱动速度
    car.speed = Mathf.Lerp(minSpeed, maxSpeed, HNNKBridge.Instance.SmoothedAttention / 100f);
    car.Turn(steer);
}
```

推荐映射（官方小车同款思路）：
- **头动** `g.yawDelta`（左右转头）→ 转向/水平移动；`g.pitchDelta`（抬头低头）→ 油门/前后
  （用 `yawDelta`/`pitchDelta` 相对值而不要用 `focus_x/focus_y` 绝对屏幕坐标，游戏更好调）
- **注意力** `SmoothedAttention/100` → 速度、缩放、亮度、"蓄力条"
- **眨眼** 单眨眼=确认/变色，双眨眼=启停/大招（窗口默认 700ms，可调 `doubleBlinkWindowMs`）

## 四、免头环调试（Mock 服务器）

平台在线模式必须连真头环（有穿戴检测），基础篇没有回放功能。所以开发期用模拟器：

```bash
python HNNKMockServer.py                 # 监听 8000, 键盘模拟
```

Unity 端**代码零改动**——连接逻辑一样，只是对面换成模拟器。键盘控制：
`b`=眨眼，`1~5`=注意力档位，`A/D`=偏航，`W/S`=俯仰，`R`=回正，`Q`=退出。

### 录制与回放真实数据

戴头环做一次真实验时可以顺手录下来，以后无限回放（演示/回归测试不用再戴头环）：

1. 录制：写一个转发器不现实，最简单的办法——先用模拟器对 Unity 联调，真实数据回放用于演示
   时长对齐的场景；或基于 `--record` 录制模拟会话做自动化回归：
   ```bash
   python HNNKMockServer.py --record session.jsonl
   python HNNKMockServer.py --replay session.jsonl --loop   # 循环回放
   ```

### 联调真平台前

- 先关掉 Mock 服务器（它占了 8000 端口，平台也用 8000）。
- 平台和 Unity 在同一台电脑：IP 用 `127.0.0.1`；分机部署时 IP 填平台那台机器的局域网地址。

## 五、常见问题

- **连上但没数据**：平台里没点"开始"，或选的不是"在线模式"；眨眼平时无输出是正常的（事件式）。
- **注意力数值跳变大**：正常，1Hz 输出本身就是波动的，游戏里务必平滑（脚本已带 `SmoothedAttention`）。
- **头动控制漂移**：头部保持水平、脸朝正前方时点平台"陀螺仪校准"+ Unity 里 `CalibrateGyro()`。
- **眨眼误触发频繁**：换 `blink_SubjectIndependent` 通用模型先试；或游戏里只响应双眨眼。
- **打包 exe 后平台启动不了**：确认范式里 `terminalFilePath` 指向新 exe 的绝对路径（正斜杠 `/`）。

## 六、协议速查（`ipc_algorithm_test` 载荷）

```jsonc
// 注意力 (每 1s)
{"msg":"ipc_algorithm_test","algorithm_name":"attention","result_args":{"data":62}}
// 眨眼 (事件式)
{"msg":"ipc_algorithm_test","algorithm_name":"blink","result_args":{"data":"1"}}
// 头动 (每 40ms)
{"msg":"ipc_algorithm_test","algorithm_name":"gyroscope","result_args":{"data":{
  "focus_x":960.0,"focus_y":540.0,
  "focus_area_x":0.0,"focus_area_y":0.0,"focus_area_width":1920.0,"focus_area_height":1080.0,
  "gyroscope_x":12.3,"gyroscope_y":-4.5,"gyroscope_z":1.0}}}
```
帧格式：`[4 字节大端 payload 长度][UTF-8 JSON]`；连接成功后平台先下发 `ipc_user_info`。
