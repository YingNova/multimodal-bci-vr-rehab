# 康游智创 · 五项训练与本机 MySQL

本目录包含 [Python 同步服务](service.py)、[Unity 采集组件](RehabSensor.cs)、Electron 接入代码、[建表脚本](../sql/rehab-sync/schema.sql)、[场次汇总视图](../sql/rehab-sync/review.sql) 和 [DataGrip 查询](../sql/queries/DataGrip.sql)。完整接入说明见 [后端连接架构](../docs/backend-architecture.md)。源码不含数据库凭证、患者记录、运行目录或游戏二进制文件。

**已构建时**，从本目录的 `Release/康游智创.exe` 启动。在 Release 目录内可直接打开同目录的康游智创程序。登录页应有「MySQL 联机版」字样。单独启动游戏不会创建联机场次。

## 从源码部署

在 Windows 上使用 Python 3.13、MySQL 8 和与目标游戏兼容的 Unity Mono 工具链。请保留同级的 `sql` 目录。以下步骤从 `rehab-sync` 目录执行。仅需安装数据表时可跳过游戏构建。

1. 使用 `python -m pip install -r requirements.txt` 安装依赖。构建时会把当前 Python 解释器路径写入本机生成的 Electron 主进程，需保留该环境。
2. 在本机 MySQL 的 `127.0.0.1:3306` 准备 `stroke_rehab_game` 库。把数据库凭证保存在仓库外的 `%USERPROFILE%\.kangyou\local_config.json`，或用环境变量 `KY_DB_CONFIG` 指向现有的本机 JSON 文件。该文件需包含字符串字段 `MYSQL_USER` 和 `MYSQL_PASSWORD`。只向需要的本机用户开放读取权限。不要把凭证写进源文件。
3. 在目标库先确认同名对象的用途。从仓库的 `sql/rehab-sync/` 子目录依次执行 `schema.sql` 和 `review.sql`，或在配置好安装权限后运行 `python service.py --install`。脚本按需建表并更新同名视图，不导入账号和训练记录。运行期账号应具有所需的读写权限，旧账号识别需要读取三张旧身份表（若存在）。安装权限与运行权限可分开配置。
4. 准备 [2.14 桌面原包及五个游戏原包](../releases/README.md)，解压到仓库外的本机目录。下面的变量均为构建时设置，路径应指向完整目录。`KY_DB_CONFIG` 如有设置，运行 APP 时也须保留。
5. 执行 `python prepare.py copy sensors app`。脚本复制原包、编译并登记采集组件、为 2.14 页面加入联机功能。保留游戏的 `_Data` 和其余依赖。若原版页面已改版，脚本会校验关键位置，需按实际版本核对后再构建。

| 构建变量 | 指向或默认值 |
|---|---|
| `KY_APP_SOURCE` | 含 `resources/app/main.js` 的原版 APP 目录，默认 `inputs/app` |
| `KY_GAMES_SOURCE` | 五项游戏根目录，默认 `inputs/games`，子目录如下 |
| `KY_UNITY_DATA` | Unity 编辑器的 `Editor/Data`，默认使用 Program Files 下的 2022.3.62f2c1 |
| `KY_PLATFORM_EXE` | HybridBCI 可执行文件完整路径，也可在构建后的 APP 设置里选择 |

```text
Arm/SkyClock Arm Rehab.exe
XuanQianXuanHou/BilibiliChangjingStudy.exe
Finger/HandsRehab2.exe
brain/BrainOnly/BrainRehab2.exe
brain/MultimodalBCI/SpringRehab.exe
```

## 第一次使用

1. 启动本机 MySQL，使用当前电脑原有的数据库配置。打开联机版，选择注册。患者本人训练时请选择患者角色，并使用自己的账号。训练归属以启动游戏时登录的账号为准。
2. 注册成功会回到登录页。下次在同一 Windows 用户配置下打开会提示已注册，输入密码即可。换电脑、换系统用户或清理本机存储后需手动输入用户名。重复注册会被拦截。用户名相同的旧库账号请优先用原密码登录。
3. 在「康复训练」填写患侧、辅助方式、训练前疼痛和疲劳等可选资料。已有专业评估时，可以分别转录上肢和手的 Brunnstrom 分期、FMA-UE 运动分和原评估日期。分期和量表留空表示未知。下次训练会带出上次的评估和辅助方式，请先核实。
4. 确认摄像头或头环可用。脑机和多模态游戏先在 HybridBCI 配置 TCP 8000，连接设备并进入在线采集，再启动游戏。若 8000 被占用，确认占用程序和平台是否已经运行。改端口时游戏客户端和平台必须同步配置。
5. 点击五个入口之一，进入游戏后的准备阶段也会产生采样。APP 约每 2.5 秒刷新一次。训练中查看「最近 60 场记录 → 详情」可获知最近一次查询的汇总。再次点击详情刷新。退出游戏后，可在下一场开始前补填最近一场的疼痛、疲劳自评。自评 0 表示无此感受，10 表示最强。
6. 若需在 DataGrip 核对，刷新 `stroke_rehab_game`，打开仓库中的 `sql/queries/DataGrip.sql`。先执行第 1 段，游戏仍在运行时重复执行，观察 `seq` 和 `sample_count` 增长。第 2 段看注册和登录，第 3 段看训练汇总，第 4 段看具体采样。界面没有自动刷新时要重新执行查询。

## 原版接入核查

| 原始 Windows 游戏 | 原版行为 | 联机版的记录 |
|---|---|---|
| 大臂时钟 SkyClock Arm Rehab | 角度、尝试和报告保存在游戏侧 | 当前侧、组次、目标 / 实际侧抬角、保持、躯干侧倾、尝试峰值和结果 |
| 前臂旋前旋后 BilibiliChangjingStudy | 存在 `GameReport.Report` 和 `/api/game/report`，检查的发布版未发现训练流程调用。9999 接收链路未实现实时写库 | 目标方向与手侧、实际识别方向、保持进度、分侧旋前 / 旋后正确、错误、未识别计数 |
| 对指康复 HandsRehab2 | 本地游戏计分 | 指别、对指距离、保持状态、各指成功 / 未完成、抓握与释放成功 / 未完成、手侧匹配 |
| 注意力与头动 BrainRehab2 | 从平台 TCP 8000 读取设备数据，游戏内报告 | 连接、新鲜度、校准、注意力、头倾、角速度、任务、头动与制动结果 |
| 多模态融合 SpringRehab | 多场景、头环输入及本地结果 | 环节、轮次、季节和单项模式，按当前组件追加抬臂、腕部翻转、手部、飞行和头环字段 |

检查的是2.14 APP 和上表列出的五个 Windows 构建。原版未核实任何一款能在真实游戏流程中连续写入 MySQL。历史表有记录不能确定来自哪个构建。联机版不把不明来源的历史成绩自动归给新账号。医生端的示例档案、统计演示、单独的脑电分析和演示助手与真实训练库分开。

## 数据怎么走

```mermaid
flowchart LR
  P[患者本人] --> A[Electron 联机版]
  A <-->|本机私有管道| S[Python 同步服务]
  S -->|创建场次后启动| G[五个 Unity 游戏之一]
  C[摄像头] --> G
  B[头环] --> H[HybridBCI]
  H -->|TCP 8000| G
  G -->|数值与状态| Q[按场次暂存]
  Q --> S
  S -->|本机 3306| M[(stroke_rehab_game)]
  M --> V[实时与汇总视图]
  V --> D[DataGrip]
```

- APP 主进程使用私有管道启动本地服务。游戏无需数据库口令。注册和成功登录事务提交后才返回。新口令以 scrypt 哈希保存，登录事件只保存账号、事件种类和时间。新登录提示只保留最近的账号名与角色，关闭后需要重新验证密码。
- 旧 MySQL 账号在成功验证旧密码后建立映射，旧表保持原样。旧表跨角色重名时需要核实身份。原 APP 的本机注册记录仅在当前用户能读取该存储且原密码验证通过时逐个迁入。若数据库已有同名身份，以数据库验证为准。旧内置演示凭证没有导入。
- 每次通过 APP 启动游戏创建独立场次。Unity 记录组件正常运行时约每 0.5 秒采一帧，进程可能因失焦、场景切换或暂停降频。服务约每 0.35 秒查一次待传文件，按场次和序号去重，提交后删除已传文件。既有训练中数据库短暂中断时，记录保留在 `pending`，恢复连接后自动重试。请保留该目录。断线期间无法注册、登录或创建新场次。
- 仅记录游戏状态和派生量，不在新表保存摄像图像、原始脑电、头环口令。旧游戏或原采集平台自身保存的文件仍由原程序管理。若电脑断电或强制关闭，可能存在未正常结束的场次，可以通过查询第 5 段排查。
- 联机版使用本机 Python 和独立的 MySQL 配置，完整目录一起保留，单拷贝 exe 不可用。原 Flask 后端、原游戏源码和原 APP 均未覆盖。其他设备部署前需配置运行路径、独立数据库权限和用户数据访问控制。不要把含真实账号、日志、数据库配置或待传数据的目录提交到 GitHub。

## DataGrip 表与字段

| 对象 | 用途 |
|---|---|
| `rehab_account` | 统一账号主键、唯一用户名、角色、邮箱、密码哈希、旧账号映射和登录时间 |
| `rehab_auth_event` | 注册、成功登录、旧库迁入事件 |
| `rehab_assessment` | 患侧、上肢分期、手分期、FMA-UE、原评估日期和录入来源 |
| `rehab_session` | 一次游戏启动关联一个账号、一个评估快照及训练前后自评。关闭进程不代表完成处方 |
| `rehab_sample` | 主键为 `session_id + seq`。含采样时间、接收时间、进程经过毫秒、练习和信号标记、JSON 指标 |
| `rehab_latest` | 每场最近一条事件，适合运行中观察 |
| `rehab_session_review` | 各场分侧峰值、有效采样、连续有效信号时长、注意力平均值等。供详情和复盘按需查询 |

时间字段使用 UTC。APP 按本机时区显示，示例查询按 UTC+8 显示。游戏名 `arm / forearm / hand / brain / fusion` 对应上表次序。`ready` 和 `exit` 为进程事件，只有 `sample` 增加采样条数。启动失败、异常中断和闭合状态分别记作 `launch_failed / interrupted / closed`。

### 读数和临床边界

- 上肢与手分别记录 Brunnstrom Ⅰ–Ⅵ 期。FMA-UE 仅用上肢运动部分 0–66 分。这些值来自转录，不是给游戏积分套用临床量表。游戏不自动分期，不改变训练处方，不给出个体康复诊断。
- 同一患侧、同一任务、相近辅助条件下再比较动作目标、重复和保持表现。大臂侧倾可供复核躯干代偿。前臂为方向分类，没有连续旋转角度。对指距离沿用游戏的图像量纲，不作为毫米。注意力是平台提供的指标，受设备算法和信号状态影响。多模态每个环节的输入不同。
- `practice` 标注游戏可识别的键盘模拟或练习。`signal_valid` 依据各游戏可见状态判断，如相应手侧和追踪、头环数据新鲜度与校准等。融合模式可以只有一个通道有效，需同时看具体通道标志。信号有效不意味着动作正确或完成训练。练习采样不计入有效数。
- `observed_seconds` 仅累计相邻序号均有效、间隔不超过 1.5 秒的时间。它不是运动处方时长。信号比例的分母包含非练习准备和暂停帧。计数型指标是游戏累积值，不能把每帧相加。视图只展示有效帧中观察到的计数峰值，场景重置或动作间隔很短可能漏掉末次值。
- 对指数据 `hand_pinchOk / hand_pinchMiss` 数组顺序为食、中、无名、小指。前臂 `CorrectCount / WrongCount / NotDetectedCount` 分开保存，未识别不能当作动作错误。以 `head_ / brake_ / arm_attempt_` 开头的尝试字段为最近一次及累积数量的快照。缺失字段表示当时无可用读数。

相关依据见 [Brunnstrom 恢复分期研究](https://pubmed.ncbi.nlm.nih.gov/27495103/)、[哥德堡大学 Fugl-Meyer 评定资料](https://www.gu.se/en/neuroscience-physiology/fugl-meyer-assessment) 和 [加拿大卒中最佳实践上肢康复指南](https://www.strokebestpractices.ca/recommendations/stroke-rehabilitation-delivery/1-initial-stroke-rehabilitation-screening-and-assessment)。这些资料用于确定记录项，未验证本游戏测量的临床精度。

## 工程与验证

以下测试使用合成身份和随机命名的临时库。请使用隔离的测试环境和具备创建、删除测试库权限的测试账号。测试不会在业务表插入测试记录。运行游戏和桌面测试前需完成本地构建。

- `test_mysql.py` 使用临时数据库及五个真正的 Unity 进程，验证进程存活时连续入库、重放去重、账号隔离、分期与训练后自评。
- `test_desktop.py` 使用临时用户目录和临时库，验证实际 APP 注册、关掉重开、提示、登录、从页面启动大臂时钟、读取新样本和详情、迁入旧本机注册记录。
- `test_quality.py` 使用明确的模拟输入，验证五项统计、排除练习和无效帧、断线后补传。测试自动清除其创建的临时库。
