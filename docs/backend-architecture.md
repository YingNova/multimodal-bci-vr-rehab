# 康游智创 · 后端连接架构

**从联机版 APP 启动五项训练**，使用 [rehab-sync](../rehab-sync/README.md) 的 Python 本地服务和 MySQL 8。**只需头环控制游戏**，可以使用原有的 TCP 直连。设备控制、训练入库和可选的云端同步分别验证。看见游戏响应不等于训练已入库。

| 所需功能 | 接入方式 | 核验位置 |
|---|---|---|
| 注册、登录、个人训练历史 | Electron → Python 私有管道 → MySQL | `rehab_account`、`rehab_auth_event`、APP 的训练记录 |
| 五款游戏运行中入库 | APP 启动带采集组件的 Unity → 本机队列 → MySQL | `rehab_latest` 的序号和采样数随时间增加 |
| 每场训练复盘 | 带账号归属校验的详情请求 | `rehab_session_review` 和 APP 的「详情」 |
| 头环控制或旧系统联调 | HybridBCI 直连或旧版 Python 桥接、Flask | 本文后半部分的原有链路 |
| 分发到其他电脑、云端统计或随访 | [两种部署方式与两种云端用途](deployment-and-cloud.md) | 设计方案，未启用云端上传 |

## 两种本地存储方式

[SQLite 单机版](../standalone/README.md)与 MySQL 联机版共享游戏采集方式，区别在于本地服务的存储和运行环境。单机版使用内置运行环境并自动创建个人 SQLite 文件。联机版由本机 MySQL 保存账号和训练数据。两端不会自动互传账号或训练记录。

## 联机版的数据流

```mermaid
flowchart TB
    A["Electron · 康游智创 2.14 联机版"] <-->|"私有管道 · JSON 行"| S["service.py · 账号、场次与同步"]
    S -->|"建立场次后启动"| U["Unity 游戏 + RehabSensor.dll"]
    C["摄像头"] --> U
    H["头环"] --> P["HybridBCI"]
    P -->|"TCP 8000 · 设备事件"| U
    U -->|"约 0.5 秒一次"| Q["pending · 按场次暂存"]
    Q -->|"提交后清除"| S
    S <-->|"本机 3306 · PyMySQL"| D[("stroke_rehab_game")]
    D --> V["rehab_latest / rehab_session_review"]
    V --> G["DataGrip 开发核验"]
```

1. **账号**　[桌面主进程](../rehab-sync/desktop-main.js) 仅向本地页面开放指定操作。[Python 服务](../rehab-sync/service.py) 在数据库事务中写入新账号、scrypt 口令哈希及注册或成功登录事件。下次打开时在同一用户配置下提示已注册，仍需验证密码。可验证的旧账号按原身份迁入，不自动导入原库明细。
2. **场次**　APP 以登录身份建立评估快照和场次。分别转录上肢和手的 Brunnstrom 分期、FMA-UE 运动分、评估日期，以及患侧和辅助方式。训练前后可记录疼痛与疲劳。未知项留空。游戏表现不用于自动判定临床分期。
3. **采集**　[Unity 采集组件](../rehab-sync/RehabSensor.cs) 只在由 APP 提供场次目录时运行，按当前游戏输出数值、状态和质量标记。启动与退出事件单独记录。键盘练习和无效输入不计入有效采样。采集范围见[五项训练字段说明](../rehab-sync/README.md#原版接入核查)。
4. **入库**　同步进程约每 0.35 秒检查一次队列。每条记录使用 `session_id + seq` 唯一标识，数据库提交后才清除对应文件。已启动的训练遇到短时断线可以补传。没有数据库连接时不能登录或建立新场次。
5. **读回**　APP 约每 2.5 秒刷新当前账号的最近 60 场记录。最新状态包含准备和暂停采样。汇总视图只对符合条件的相邻样本估算连续有效信号时间，计数型字段取观测峰值，不把每帧的累计分数相加。

### 安装与核验

在 `stroke_rehab_game` 中按顺序执行 [schema.sql](../sql/rehab-sync/schema.sql) 和 [review.sql](../sql/rehab-sync/review.sql)。共五张表、两个查询视图。详见[本机配置与构建](../rehab-sync/README.md#从源码部署)。不要把旧版训练汇总表和新版采样表拼接计数。

```mermaid
erDiagram
    rehab_account ||--o{ rehab_auth_event : logs
    rehab_account ||--o{ rehab_assessment : records
    rehab_account ||--o{ rehab_session : owns
    rehab_assessment o|--o{ rehab_session : contextualizes
    rehab_session ||--o{ rehab_sample : contains
```

用 [DataGrip.sql](../sql/queries/DataGrip.sql) 按下列顺序验证。脚本只有查询和会话变量，不含数据库导出。

- 注册后重启 APP，确认提示已注册并要求重新登录。检查 `rehab_auth_event` 有注册、登录事件。
- 从「康复训练」进入游戏。在进程运行时重复查看 `rehab_latest`。序号增长而有效数为零时，先检查练习模式、动作阶段、左右侧、摄像头或头环状态。
- 退出游戏后核对 `rehab_session_review` 和训练后自评。

## 原有头环直连、Python 桥接与 Flask 接口

以下六节描述原有游戏成品和 `master/backend` 服务。新联机版的本地采集服务不需要运行 5000 或 9999 端口，旧版 Flask 的 `/monitor` 也不会自动读取 `rehab_*` 表。

**脑控飞行直连时，不需要启动 Flask、Python 桥接服务或 MySQL。** 头环通过蓝牙把信号送到 HybridBCI 平台，平台计算注意力、眨眼和头动等结果。Unity 可以直接接收这些结果，也可以通过 Python 桥接服务接收游戏指令。患者档案、评估和训练历史由 Flask 提供 HTTP 接口，数据保存在 MySQL。游戏能响应头动，说明控制链路已通。要确认训练数据已保存，还要按患者编号和训练时间查库。

> `main` 提供游戏成品、直连示例、SQL 和独立的 `rehab-sync` 源码。[`master/backend`][backend] 提供 Flask 和 Python 桥接源码。下表列出各模式需要的组件，实际成品接入范围见第 6 节。

| 想做什么 | 要运行的组件 | 成功标志 |
| --- | --- | --- |
| 用头环控制脑控飞行 | 头环、HybridBCI、带 `HNNKBridge` 的 Unity 游戏 | 游戏连到平台的 8000，在线模式下有算法事件 |
| 给指令型游戏转发脑控结果 | HybridBCI、Python 桥接服务、带 `Link` 的 Unity 游戏，需配置数据库 | 桥接连上 8000，游戏连上 9999，收到对应的 `cmd` |
| 保存训练数据并查历史 | 已实现上报的客户端、Flask 或桥接服务、MySQL | 按患者和时间查到本次新增记录 |
| 查看最新动作角度 | MySQL、Flask、浏览器及正在上报动作的客户端 | `/monitor` 中的患者、关卡和时间与本次训练一致 |

## 1. 谁连接谁

图中实线箭头表示主要数据流。TCP 连接由表中的客户端主动发起。A、B 是两种 Unity 接入方式，按游戏使用的脚本选择。

```mermaid
flowchart TB
    H["脑电头环"] -->|蓝牙| P["HybridBCI 平台 · TCP 8000"]
    P -->|A · 算法结果| U["Unity · HNNKBridge"]
    P -->|B · 算法结果| B["Python 桥接服务 · TCP 9999"]
    B -->|游戏指令| L["Unity · Link"]
    L -.->|可选 · 注册、训练帧、结束汇总| B
    B -->|独立 SQLAlchemy 会话| D[("MySQL / MariaDB · 3306")]
    C["已接入 API 的客户端"] -->|HTTP JSON| F["Flask · HTTP 5000"]
    M["浏览器 · /monitor"] -->|轮询最新一帧| F
    F -->|Flask-SQLAlchemy + PyMySQL| D
    G["DataGrip"] -.->|开发时查表| D
```

| 默认端口 | 监听方 | 主动连接方 | 格式与配置 |
| --- | --- | --- | --- |
| TCP 8000 | HybridBCI 或模拟器，二选一 | A 的 Unity，或 B 的 Python 桥接 | 4 字节大端长度 + UTF-8 JSON。A 配 `serverIp/serverPort`，B 配 `BCI_HOST/BCI_PORT` |
| TCP 9999 | Python 桥接的 `UnityServer` | 使用 `Link` 的 Unity | 每条 UTF-8 JSON 以换行符 `\n` 结束。桥接配 `UNITY_HOST/UNITY_PORT` |
| HTTP 5000 | Flask 的 `app.py` | 业务客户端、浏览器、实现了 HTTP 上报的游戏 | `/api/...` 收发 JSON，`/monitor` 返回网页 |
| TCP 3306 | MySQL 或 MariaDB | Flask、Python 桥接服务、开发时的 DataGrip | MySQL 协议。两个 Python 进程各自连接同一目标库 |

同机联调优先使用 `127.0.0.1`。如果平台只监听某个网卡地址，客户端要连接该地址。跨机时，`127.0.0.1` 指向客户端自己。DataGrip 用于管理和核验数据库，关闭它不会停止 MySQL 服务。

## 2. 一条注意力数据如何到达游戏

平台在多模态综合控制的在线模式下发送 `ipc_algorithm_test`。下面只展示消息体，实际发送时，长度头写的是 **UTF-8 消息体的字节数**，不含头部的 4 字节。

```json
{"msg":"ipc_algorithm_test","algorithm_name":"attention","result_args":{"data":72}}
```

**A · Unity 直连。** [HNNKBridge.cs](../bridge/HNNKBridge.cs) 在后台线程读取 TCP 字节流，按长度拆出完整消息并入队，主线程在 `Update()` 中解析和派发事件。上例触发 `OnAttention(72)`。脚本默认每 3 秒尝试重连，实际值以场景 Inspector 为准。示例还支持 `OnBlink`、`OnDoubleBlink` 和 `OnGyroscope`，具体动作由游戏脚本决定。按[桥接说明](../bridge/README.md)，注意力约每秒一次，头动约每秒 25 次，眨眼只在事件发生时推送。这里接收的是算法结果，不能据此推断已采集或保存原始 EEG 波形。

**B · Python 转发。** [bci_bridge_server.py][bridge] 作为客户端连接平台，同时向 Unity 提供 9999 端口。上例的注意力大于 50，桥接会发出下面这一行，实际行尾还要附加换行符。

```json
{"cmd":"FORWARD","param":"","intensity":72}
```

注意力不高于 50 时发 `BACKWARD`，眨眼值为 `"1"` 时发 `JUMP`，`gyroscope_x` 大于 0.1 时发 `RIGHT`、小于 −0.1 时发 `LEFT`，P300、SSVEP、MI 等结果映射为 `SELECT`。桥接只保留一个活动的 Unity 连接，新连接会替换旧连接。

**两个端口的拆包规则不同。** 仅把 `HNNKBridge` 的目标改成 9999 无法解析桥接指令。反过来，按行读取的 `Link` 也不能直接解析 8000 上的长度帧。

## 3. 训练数据如何写入和读回

[Flask 入口][app] 和 [Python 桥接][bridge] 是两个独立进程。前者处理 HTTP，后者处理 TCP。两者共用[数据库配置][config]和模型，桥接通过自己的 SQLAlchemy 会话写库。启动 Flask 不会自动启动桥接。当前监控页使用 HTTP 轮询，实时游戏连接使用 TCP。只上报动作帧的游戏也可以连接 9999。桥接先启动 Unity 监听，再尝试连接平台，平台离线时会重试。

| 数据粒度 | 写入入口 | 目标表 | 如何读取 |
| --- | --- | --- | --- |
| 一条算法结果 | 桥接收到 `ipc_algorithm_test`，且 `BRIDGE_LOG_EVERY_RESULT` 开启 | `experiment_record`，算法名写入 `experiment_type`，消息体写入 `extra_data` | 按患者、时间和算法名查表 |
| 一帧动作或一条兼容训练数据 | 桥接收到 `training_frame`，或 `POST /api/training/save` | `train_real_time_data`，通过 `patient_id`、`level_id` 关联患者和关卡 | `GET /api/training/history`、`GET /api/training/stats` |
| 一场游戏的 TCP 结束消息 | 桥接收到 `training_result` | `experiment_record`，类型为 `unity_direct` | 按该类型查表 |
| 一次训练的 HTTP 会话摘要 | `POST /api/training/record` | `training_record`，包括游戏、时长和结果 | `GET /api/training/records` |
| 导入的 EEG 指标 | `POST /api/eeg/import` | `eeg_session` | `GET /api/eeg/`、`GET /api/eeg/stats` |

以上接口是服务端提供的能力。直连示例没有自动上报步骤，本地导出的 JSON 或 CSV 也不会自动入库，TCP 的 `training_result` 也不会自动生成 HTTP 会话摘要。统计完整训练场次时，应先确保每场只提交一次会话摘要，再按 `training_record` 统计。[训练接口][training]中的 `stats.total_sessions` 实际统计动作表的行数，逐帧写入时，一场游戏可能对应很多行。

### 从一次抬臂到监控画面

1. 使用测试库中已有的患者与关卡。桥接客户端可以先发 `register` 绑定 `patient_id`，再发 `training_frame`。以下是 **9999 上的两行消息**，请把示例标识换成测试库中的有效值。

   ```jsonl
   {"type":"register","patient_id":"DEMO-001"}
   {"type":"training_frame","patient_id":"DEMO-001","level_id":1,"shoulder_abduction":65.5,"is_qualified":true,"game_score":80}
   ```

2. 桥接把第二行写进动作表。帧内的 `patient_id` 优先，其次使用桥接当前身份，最后才回退到开发默认值。平台的 `ipc_user_info` 也可能更新当前身份。**平台账号与康复库患者编号需要明确对应**，每次换人都应重新绑定。若关卡无法匹配，桥接可能回退到已有的最小关卡编号。
3. [监控页][monitor]约每 500 毫秒请求一次 `GET /api/monitor/data`，返回全表按 `train_time` 排序的最新一条动作及目标角度。它没有按患者过滤。多人同时训练时，用 `GET /api/training/history?patient_id=DEMO-001` 核对个人记录。
4. 如果游戏只支持 HTTP，可将第二行去掉 `type` 后提交到 `POST /api/training/save`，成功响应包含 `data_id`。同一帧只走一种写入方式，避免重复计数。

在 DataGrip 中可用下面的只读查询核实动作明细。用本次测试的患者编号替换 `DEMO-001`，对照训练时间和得分，避免把以前的数据当成本次结果。

```sql
SELECT t.data_id, t.train_time, g.game_name, g.level_name,
       t.shoulder_abduction, t.is_qualified, t.game_score
FROM train_real_time_data AS t
JOIN game_level_config AS g ON g.level_id = t.level_id
WHERE t.patient_id = 'DEMO-001'
ORDER BY t.train_time DESC, t.data_id DESC
LIMIT 5;
```

## 4. 业务接口与数据库

[登录接口][auth]通过 `POST /api/auth/login` 签发 JWT，`GET /api/auth/profile` 使用 `Authorization: Bearer <token>`。患者对应 `patient_info`，医生及管理员对应 `doctor_info`。其他业务数据主要按 `patient_id` 关联。

| 业务 | 常用 HTTP 接口 | 对应表 |
| --- | --- | --- |
| 患者档案 | `GET /api/patients/`、`GET /api/patients/<patient_id>` | `patient_info` |
| 问卷 | `POST /api/questionnaire/submit`、`GET /api/questionnaire/history` | `questionnaire_record` |
| 临床评估 | `POST /api/assessment/submit`、`GET /api/assessment/latest` | `clinical_assessment` |
| 量表与建议 | `GET/POST /api/scales/`、`GET/POST /api/advice/` | `scale_assessment`、`doctor_advice` |
| 关卡配置 | 训练数据通过 `level_id` 查询关卡名称和目标角度 | `game_level_config` |

根目录 SQL 记录了较早的表结构。实际联调应以目标库和 [master 的模型][models]为准。例如，临床评估提交写入 `clinical_assessment`，只查旧表 `stage_assessment` 会漏掉这些记录。

> 当前 `master` 是开发配置。训练和监控等路由未统一要求 JWT。涉及真实数据的部署还需落实患者级访问控制、密码哈希、独立密钥、关闭调试模式及受限的数据库网络访问。

## 5. 同机联调与端口排查

**只测试脑控飞行。** 在 HybridBCI 中连接头环，进入“多模态综合控制 → 自定义系统”，检查接口端口和游戏路径，进入在线模式并开始。确认 Unity 指向平台实际监听的地址和端口。没有头环时，可先退出真实平台的监听，在 `main` 根目录执行 `python bridge/HNNKMockServer.py --port 8000`，用 `1` 至 `5` 调整注意力、`B` 模拟眨眼、`A/D` 改变偏航，按 `Q` 退出。模拟器只能验证软件链路。

**需要原版 Flask 或 Python 桥接服务。** 用 [master 分支的 backend 目录][backend]，先准备 MySQL 测试库。可参考 `main` 的 [建库脚本](../sql/legacy/setup/数据库初始化.sql) 选用 `stroke_rehab_game`。在运行两个 Python 进程的环境中分别设置 `MYSQL_HOST`、`MYSQL_PORT`、`MYSQL_USER`、`MYSQL_PASSWORD` 和 `MYSQL_DATABASE`。不要把真实连接串放进文档或提交记录。

| 位置 | 操作 | 核验 |
| --- | --- | --- |
| `master/backend`，终端一 | 在虚拟环境中运行 `python -m pip install -r requirements.txt`，再运行 `python app.py` | 启动时访问数据库并创建缺失的表。访问 `http://127.0.0.1:5000/api/health` 应返回 `status: ok`，此接口本身不查库 |
| `master/backend`，终端二，仅 B 模式需要 | 在同一虚拟环境中运行 `python services/bci_bridge_server.py` | 先确认 9999 已监听，再检查桥接连接平台和 Unity 接入的两条日志 |
| 浏览器或 DataGrip | 触发一次测试上报，按测试患者读回本次记录 | 对比记录时间、关卡和数值。只有健康检查成功或监控页显示旧数据，都不足以证明本次写入成功 |

在 Windows PowerShell 中运行以下命令可查看占用进程和连接方向。

```powershell
Get-NetTCPConnection |
  Where-Object { $_.LocalPort -in 8000,8001,9999,5000,3306 -or $_.RemotePort -in 8000,8001,9999,5000,3306 } |
  Select-Object LocalAddress,LocalPort,RemoteAddress,RemotePort,State,OwningProcess,
    @{Name='Process';Expression={(Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName}}
```

| 现象 | 优先检查 |
| --- | --- |
| 提示 8000 被占用 | 看本地端口的 `Bound` 和 `Listen`，包括 IPv6 通配地址 `::`。确认占用者后退出冲突程序或重复的模拟器。若已是目标平台监听，避免重复启动 |
| 保存 8000 后找不到监听 | 保存只更新配置。进入对应的自定义系统，再查是否出现平台的 `Listen` 和客户端的 `Established` |
| 平台改到 8001 后失联 | A 同步改 Unity 场景 Inspector 中的 `serverPort`，已有成品通常需要重新构建。B 改 Python 的 `BCI_PORT` 并重启桥接，Unity 端仍连 9999 |
| 连通但游戏不动 | 核对头环连接、启用的算法、在线模式和开始状态。再确认游戏读取的是长度帧还是按行 JSON |
| 游戏可控却没有记录 | 先确认游戏确实发送了上报消息，再检查所用版本是否注册该接口、患者及关卡是否存在、写入日志和目标表。桥接写训练帧失败时会向 Unity 返回 `DB_ERROR` |

## 6. 仓库版本与接入边界

- **[main 的原始成品与示例](../releases/README.md)** 包含 Windows 游戏、桌面 APP、SQL 和 [Unity 直连示例](../bridge/README.md)。2.14 桌面包的 SHA-256 与[发布清单](../releases/SHA256SUMS.txt)一致。其页面使用 `localStorage` 保存本地状态，通过 Electron 的 `launch-game` 启动程序。在页面、预加载脚本和主进程中未见调用上述 Flask 训练接口。不能据此认定每个打包游戏都已自动同步到数据库。
- **[master 的 Python 后端][backend]** 是本文 HTTP、TCP 和数据表说明的基准，核对版本为 `85cbeb6`。只下载 `main` 不会得到 `backend/app.py`。如需同时保留两个分支，可在 `main` 的本地克隆中运行 `git fetch origin master`，再用 `git worktree add --detach ../bci-backend FETCH_HEAD` 在相邻目录检出后端。
- **另有本地 11.2 扩展版**，包含通用游戏指标 `/api/game/report`、按游戏分表的 `/api/gamedata/<game_key>/report`、管理和脱敏导出接口 `/api/admin/*`。这组路由未在上述 `master` 版本注册。若客户端使用这些地址，先核对部署版本。扩展版的云端上传还依赖单独配置的接收服务。

[app]: https://github.com/yyq080829/multimodal-bci-vr-rehab/blob/85cbeb6c73db74e675efc756b03d500c002e3110/backend/app.py
[config]: https://github.com/yyq080829/multimodal-bci-vr-rehab/blob/85cbeb6c73db74e675efc756b03d500c002e3110/backend/config.py
[bridge]: https://github.com/yyq080829/multimodal-bci-vr-rehab/blob/85cbeb6c73db74e675efc756b03d500c002e3110/backend/services/bci_bridge_server.py
[training]: https://github.com/yyq080829/multimodal-bci-vr-rehab/blob/85cbeb6c73db74e675efc756b03d500c002e3110/backend/routes/training.py
[monitor]: https://github.com/yyq080829/multimodal-bci-vr-rehab/blob/85cbeb6c73db74e675efc756b03d500c002e3110/backend/routes/monitor.py
[auth]: https://github.com/yyq080829/multimodal-bci-vr-rehab/blob/85cbeb6c73db74e675efc756b03d500c002e3110/backend/routes/auth.py
[models]: https://github.com/yyq080829/multimodal-bci-vr-rehab/tree/85cbeb6c73db74e675efc756b03d500c002e3110/backend/models
[backend]: https://github.com/yyq080829/multimodal-bci-vr-rehab/tree/85cbeb6c73db74e675efc756b03d500c002e3110/backend
