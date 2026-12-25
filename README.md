# Multimodal BCI-Integrated VR System for Post-Stroke Upper-Limb Rehabilitation

**康游智创 · 基于多模态脑机接口的 VR + AR 脑卒中上肢康复系统**

**[单机安装版 1.2.0](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-Standalone-1.2.0-x64.exe)　·　[APP 解压版 2.14.2](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-APP-2.14.2-x64.zip)　·　[五款独立游戏](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/tag/v1.2.0)**  _**都要安装在英文目录下，否则MediaPipeUnity无法开启摄像头。**_

[安装与使用](#安装与运行) · [本版源码](studio/) · [发布记录](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/tag/v1.2.0)

**[查看 APP 和游戏截图](#功能截图)** · **[在线播放 APP 演示](#桌面-app-演示)** · **[在线播放游戏演示](#康复游戏演示)**

[五款游戏](releases/README.md) · [运行与部署](rehab-sync/README.md) · [脑控接入](bridge/README.md) · [数据库](sql/README.md)

## 项目简介

康游智创将卒中后的上肢动作和注意力训练放进可交互的 Unity 场景。训练者可以用抬臂角度对准时钟刻度、翻转前臂触发舞台效果、用拇指依次触碰其他手指点亮灯塔，也可以用注意力和头动控制飞船。系统把目标、反馈和记录放在同一次训练里，便于回看哪些动作完成了、哪些阶段没有取得有效信号。

## 五项训练

| 训练 | 场景中的任务 | 可复核的记录 |
| --- | --- | --- |
| **大臂时钟** · 肩外展 | 分侧标定，按时钟刻度提示侧抬上臂，到达目标角度后保持，再放下并重复 | 目标与实际角度、保持时间、躯干侧倾、尝试结果 |
| **星光舞台** · 前臂旋前旋后 | 依照目标翻转左或右前臂，保持指定方向，触发舞台反馈 | 目标手侧、方向、保持进度、正确、错误和未识别次数 |
| **星光灯塔** · 对指与握放 | 拇指依次与食指至小指对指，配合握拳、张开动作点亮灯塔并引导小船 | 目标手指、对指距离、分指完成情况、抓握与释放结果 |
| **脑控飞船** · 注意力与头动 | 用注意力调节速度，以头部倾斜控制方向，按提示眨眼制动 | 信号状态、注意力、头倾角、角速度和制动反应时间 |
| **多模态融合康复** | 在同一轮训练中切换抬臂、前臂翻转、对指与握放、注意力和头动任务，可按环节练习 | 当前环节、轮次、动作指标以及各通道的有效状态 |

## 系统架构图

以大臂时钟为例，摄像头采集姿态，游戏估计目标侧上臂角度并与本轮目标比较。训练者根据画面和语音提示调整动作。记录同时保留躯干侧倾和保持情况，复盘时可以结合目标角度查看动作过程。手部训练使用 MediaPipe 的手部关键点，前臂旋转记录的是方向分类。

```mermaid
flowchart LR
    C["摄像头"] --> P["MediaPipe · 姿态与手部关键点"]
    H["头环 · EEG / EOG / IMU"] --> B["HybridBCI · 信号处理"]
    P --> U["Unity · 五项训练"]
    B -->|"TCP 8000"| U
    U --> F["视觉与声音反馈"]
    A["康游智创 APP"] -->|"选择训练并建立场次"| U
    U --> S["场次采样与质量标记"]
    S --> D[("本地数据存储")]
    D --> R["训练记录与复盘"]
```

项目设计还包括 P300 / SSVEP 意念控制实验。各成品使用的通道随游戏和设备配置而变。脑控飞船主要使用注意力、头动和眨眼事件。原有指令型游戏也可通过 [Python 桥接链路](docs/backend-architecture.md) 接收控制指令。

## 功能截图

![单机版康复训练页，含大臂时钟、前臂旋前旋后、对指、注意力与头动、多模态融合五个入口](media/screenshots/training.jpg)

| 本机注册与登录 | 个人工作台 |
| --- | --- |
| ![单机版登录页](media/screenshots/login.jpg) | ![使用演示账号的个人工作台](media/screenshots/dashboard.jpg) |

| 患者 · 问卷提交后的游戏等级 | 医生 · 独立演示档案 |
| --- | --- |
| ![自评结果和推荐入口](media/screenshots/level.jpg) | ![医生查看五款游戏的训练示例](media/screenshots/demo.jpg) |
| **医生 · 模拟趋势与训练明细** | **单机版 · 选择安装位置** |
| ![模拟曲线](media/screenshots/demo-case.jpg) | ![自选安装路径](media/screenshots/setup-120.png) |

以上截图使用测试账号和演示数据。游戏等级仅用于选择游戏。_APP内Agent分析脑电数据，可参考releases里面的BDF文件。_

[查看 APP 2.14.2 训练界面](media/screenshots/app-2142.jpg)

### 四个独立训练游戏

| 大臂时钟 · 四季天空时钟 | 前臂旋前旋后 · 星光舞台 |
| --- | --- |
| ![大臂时钟春季场景，骨架对准目标刻度后得分](media/screenshots/games/arm-spring.jpg) | ![星光舞台的手部骨架、目标方向和保持进度](media/screenshots/games/forearm-stage.jpg) |
| 侧抬上臂对准目标刻度，按画面提示保持和放下。 | 按提示翻转前臂，查看当前识别方向和保持进度。 |
| **对指康复 · 星光灯塔** | **脑机注意力与头动康复 · 春日草地** |
| ![星光灯塔中的中指对指提示、手部预览和训练明细](media/screenshots/games/hand-lighthouse.jpg) | ![春日草地的头动躲避任务和头环状态](media/screenshots/games/bci-meadow.jpg) |
| 按目标手指完成对指，配合握拳与张开动作。 | 在航行场景中使用注意力和头动完成躲避、穿环等任务。 |

<details>
<summary>查看更多大臂时钟与脑机航行场景</summary>

| 大臂时钟 · 夏天 | 大臂时钟 · 秋天 |
| --- | --- |
| ![夏天场景的 60 度目标和保持条](media/screenshots/games/arm-summer.jpg) | ![秋天场景的右臂活动范围目标](media/screenshots/games/arm-autumn.jpg) |
| **大臂时钟 · 冬天** | **脑机航行 · 秋季星空** |
| ![冬天场景的左臂活动范围目标](media/screenshots/games/arm-winter.jpg) | ![秋季星空的飞船穿环与头环状态](media/screenshots/games/bci-starry.jpg) |
| **脑机航行 · 春季浅青海湾** | **脑机航行 · 夏日雨林** |
| ![春季浅青海湾的浮标航道](media/screenshots/games/bci-bay.jpg) | ![夏日雨林的飞行画面和头环状态](media/screenshots/games/bci-rainforest.jpg) |

</details>

### 多模态融合康复

星空航行的靠星环节将头环注意力输入与前臂旋前、旋后结合。画面可同时呈现头环状态、手部骨架及动作提示。

| 靠星环节 | 前臂旋前提示 |
| --- | --- |
| ![融合游戏中的星空靠星环节和手势画面](media/screenshots/games/fusion-approach.jpg) | ![融合游戏中的手部骨架和左手旋前提示](media/screenshots/games/fusion-palm.jpg) |

### 在线播放

视频保留早期版本的操作过程，新版界面见上方截图。原文件见 [APP 演示原视频](media/APP-demo.mp4) 和 [康复游戏原视频](releases/rehab-app-demo.mp4)。

#### 桌面 APP 演示

https://github.com/user-attachments/assets/d4f4f63e-f703-4a05-a894-7a50a27d38b7

#### 康复游戏演示

https://github.com/user-attachments/assets/f7b40e6a-0cd5-4025-bec7-48adb1878717

## 如何读训练记录

- **评估背景**　可分别转录专业人员评定的上肢和手 Brunnstrom 分期、FMA-UE 上肢运动分和评估日期，另记患侧、辅助方式与训练前后的疼痛和疲劳。未知项留空。
- **过程记录**　从接入采集组件的 APP 启动游戏，每次启动建立一个场次。训练时约每 0.5 秒记录一次状态。准备、暂停、键盘练习、追踪丢失和动作达标应分别看待。
- **结果解读**　同一任务应结合训练侧、目标和辅助方式对照。信号有效时长不能直接表示动作完成量。游戏得分不能代替临床评估，系统不根据分数自动判定分期或生成处方。

## 运行版本

| 版本 | 如何使用 | 存储位置 |
| --- | --- | --- |
| 原始 Windows 成品 | 见 [releases](releases/README.md)，使用 Git LFS 拉取后解压。可单独体验游戏 | 原版程序各自管理，单独运行不会自动绑定新版账号 |
| MySQL 联机版 | 用 [rehab-sync](rehab-sync/README.md) 构建 APP，按顺序运行 [建表脚本](sql/rehab-sync/schema.sql) 与 [汇总视图](sql/rehab-sync/review.sql) | 本机 MySQL 8，通过 [DataGrip 查询](sql/queries/DataGrip.sql) 核对 |
| SQLite 单机版 1.2.0 | [安装程序](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-Standalone-1.2.0-x64.exe)，可选择安装目录 | 当前 Windows 用户的 KangyouBCI/Standalone/Data |
| APP 2.14.2 | [完整解压后运行](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-APP-2.14.2-x64.zip)，含可选助手 | 当前 Windows 用户的 KangyouBCI/Desktop214/Data |

使用摄像头动作识别时请授权相机。要使用真实脑控输入，请在兼容的 HybridBCI 平台连接头环并开启在线模式，确认游戏与平台端口一致。安装包不含头环驱动和厂商平台。键盘练习仅供熟悉任务和调试。

## 环境要求

| 场景 | 需要准备 |
| --- | --- |
| 运行 SQLite 安装包 | Windows 10 / 11 x64、.NET Framework 4.8，安装盘建议预留 3 GB。内置 Python 运行环境与 SQLite |
| 运行 MySQL 联机版 | Windows x64、Python 3.13、MySQL 8 和 [依赖清单](rehab-sync/requirements.txt)。DataGrip 仅用于查询 |
| 从源码构建 | Windows x64、Unity 2022.3.62f2c1 的 Mono 工具链、Python 3.13、原版 APP 与 5 个完整游戏目录。单机版构建还需 Node.js 和 Windows 编译工具 |
| 真实设备输入 | 肩臂和手部动作用摄像头。头环任务需兼容的设备、驱动、蓝牙及 HybridBCI |

## 安装与运行

### 方式一 · 安装或解压最新版

**[单机安装版 1.2.0](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-Standalone-1.2.0-x64.exe)　·　[APP 解压版 2.14.2](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-APP-2.14.2-x64.zip)　·　[五款独立游戏](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/tag/v1.2.0)**

1. 登录有仓库读取权限的 GitHub 账号，选择一种桌面程序。两版均自带 SQLite、五款游戏和 Python 运行环境。更新前退出旧程序和游戏，备份数据目录。
2. 单机版可点「浏览」自选路径。安装器自动使用 KangyouBCI 子文件夹，选择其他路径时会保留旧程序。APP 请完整解压到新文件夹，运行「康游智创.exe」。
3. 患者进入「康复训练」，完成 10 题自评并查看等级和推荐。由桌面程序启动游戏，结束后查看「康复进度」。医生可从「演示档案」查看 8 份示例和 48 场模拟记录。正式患者需在「我的档案」主动关联医生。
4. 摄像头训练需要相机权限。头环输入需要驱动和 HybridBCI，开启在线采集并使用端口 8000。脑电文件导入支持 EDF、BDF 和频段汇总 CSV。
5. 在设置中打开数据目录，关闭游戏和桌面程序后备份整个 Data 文件夹。本机数据库未加密。两版数据互相独立，也不自动同步到 MySQL 或云端。

[查看本次发布的 SHA-256](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/SHA256SUMS.txt)。安装包未签名，下载后可在 PowerShell 核对文件摘要。

```powershell
Get-FileHash .\Kangyou-Standalone-1.2.0-x64.exe -Algorithm SHA256
Get-FileHash .\Kangyou-APP-2.14.2-x64.zip -Algorithm SHA256
```

| 独立游戏 | Windows x64 下载 | 解压后入口 |
| --- | --- | --- |
| 大臂时钟 | [arm-skyclock-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/arm-skyclock-windows.zip) | `SkyClock Arm Rehab.exe` |
| 前臂旋前旋后 | [forearm-rotation-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/forearm-rotation-windows.zip) | `XuanQianXuanHou.exe` |
| 对指康复 | [finger-hands-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/finger-hands-windows.zip) | `HandsRehab2.exe` |
| 脑机注意力与头动康复 | [brain-only-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/brain-only-windows.zip) | `BrainRehab2.exe` |
| 多模态融合康复 | [spring-multimodal-bci-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/spring-multimodal-bci-windows.zip) | `SpringRehab.exe` |

### 方式二 · 获取源码与原版游戏

有仓库权限的账号可使用 **Code → Download ZIP**。仓库已开启在归档中包含 Git LFS 对象。之前下载的 133 或 134 字节 ZIP 仅是指针，需要重新获取。使用 Git 时执行以下命令。

```powershell
git lfs install
git clone https://github.com/YingNova/multimodal-bci-vr-rehab.git
Set-Location multimodal-bci-vr-rehab
git lfs pull
.\releases\verify-download.ps1
```

[游戏包清单](releases/README.md)列出了每个程序入口和解压要求。只想体验游戏时，将相应的 ZIP 解压到独立目录，保留 `*_Data` 及运行库。

### 方式三 · 构建 MySQL 联机版

先按[本机环境配置](rehab-sync/README.md#从源码部署)解压原包、设置目录，并在本机准备空的 `stroke_rehab_game` 库和仓库外的数据库凭证。在仓库根目录执行以下命令。

```powershell
Set-Location rehab-sync
python -m pip install -r requirements.txt
python service.py --install
python prepare.py copy sensors app
& ".\Release\康游智创.exe"
```

训练时可重复查询 `rehab_latest` 核对采样序号。训练后从 `rehab_session_review` 查看分侧指标和有效信号时长。

## 目录说明

| 目录 | 内容 |
| --- | --- |
| [studio/](studio/) | 单机版 1.2.0 和 APP 2.14.2 实际交付源码、安装器和版本校验 |
| [standalone/](standalone/) | 历史单机版 1.0 构建与测试 |
| [rehab-sync/](rehab-sync/) | MySQL 联机版、共享 Unity 采集组件与原包适配 |
| [bridge/](bridge/) | 头环直连示例与模拟器 |
| [sql/](sql/README.md) | SQLite 和 MySQL 表结构、查询脚本、旧库字典 |
| [docs/](docs/) | 数据流、端口排查、部署和云端方案 |
| [media/](media/) | APP 操作演示与界面截图 |
| [releases/](releases/) | 游戏演示、原版桌面 APP 和五个游戏 ZIP。安装包在 [GitHub Releases](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/tag/v1.2.0) |

## 开发资料

- [后端连接架构与联调](docs/backend-architecture.md) · 本地注册、登录、五项采样、补传、旧版 Flask 接口与端口排查
- [SQL 文件索引](sql/README.md) · 联机版脚本、查询和原版资料
- [原版数据表字段与关系](sql/legacy/README.md) · 旧库维护参考
- [跨电脑部署与云端数据方案](docs/deployment-and-cloud.md) · 单机与共享账号、群体统计与个人随访。云端方案尚未启用

本项目用于康复辅助训练与研究展示。请在专业人员指导下选择适合的训练任务与强度。仓库不用于存放实际患者记录、账号凭证、采集日志或数据库备份。
