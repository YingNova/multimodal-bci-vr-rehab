# Windows 康复游戏成品

本目录保存从 `E:\1ACompetitionFiles\2finalunity` 整理出的 **Windows Unity 成品包**，以及用户提供的康游智创桌面 APP 压缩包。Unity 游戏 ZIP 保留对应的 `.exe`、`*_Data`、`MonoBleedingEdge` 和运行库目录。压缩包使用 Git LFS 管理。

| 压缩包 | 入口程序 | 内容 |
| --- | --- | --- |
| `arm-skyclock-windows.zip` | `SkyClock Arm Rehab.exe` | 天空时钟肩外展训练 |
| `brain-only-windows.zip` | `BrainRehab2.exe` | 独立脑控飞行训练 |
| `spring-multimodal-bci-windows.zip` | `SpringRehab.exe` | 四季多模态脑控与上肢训练整合版 |
| `finger-hands-windows.zip` | `HandsRehab2.exe` | 对指、握放训练 |
| `forearm-rotation-windows.zip` | `BilibiliChangjingStudy.exe` | 前臂旋前、旋后训练 |
| `kangyouzhichuang-app-2.14.zip` | `2.14APP②/康游智创.exe` | 康游智创桌面 APP；原文件 `2.14APP②.zip`，包含 APP 调用的游戏资源 |

## 下载与运行

1. 安装 Git LFS 后克隆仓库，运行 `git lfs pull` 获取 ZIP 正文。GitHub 页面下载 ZIP 时，也要确认获得的是真实压缩包，而非 LFS 指针文件。
2. 参考 `SHA256SUMS.txt` 校验下载的文件。
3. 每个 ZIP 解压到**独立文件夹**，保持原来的相对目录不变，再运行表中的 `.exe`。请勿只复制 `.exe`。APP 压缩包本身包含 `2.14APP②` 文件夹。
4. 摄像头与头环训练需要在 Windows 上接好相应设备，并按游戏界面设置。脑控数据对接说明见 [`../bridge/README.md`](../bridge/README.md)。

这些包是**已编译程序**，不能替代可在 Unity Editor 中编辑的项目源文件。项目源文件不在提供的 `2finalunity` 目录里；后续如需版本管理 Unity 工程，应另行加入 `Assets/`、`Packages/` 和 `ProjectSettings/`，排除 `Library/`、`Temp/` 与构建缓存。
