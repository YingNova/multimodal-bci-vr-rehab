# 康游智创 · SQLite 单机版

[项目首页](../README.md) · [使用说明](使用说明.txt) · [游戏与 APP 原包](../releases/README.md) · [数据库结构](../sql/README.md)

安装程序包含桌面 APP、五款 Unity 游戏、采集组件和 SQLite 运行环境。使用者无需单独安装 Python、MySQL 或 DataGrip。开发用的 [MySQL 版本](../rehab-sync/README.md) 独立保留。

## 安装与首次使用

**[下载 Windows x64 安装包](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.0.0/Kangyou-Standalone-1.0.0-x64.exe)**　·　[发布说明](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/tag/v1.0.0)　·　[校验文件](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.0.0/SHA256SUMS.txt)

登录有仓库读取权限的 GitHub 账号，在 **Assets** 下选择约 484 MiB 的 `.exe` 文件。

1. 在 Windows 10 / 11 x64 电脑上准备 .NET Framework 4.8 和约 3 GB 可用空间。运行 `Kangyou-Standalone-1.0.0-x64.exe`。当前安装程序未签名，请先将安装包的 SHA-256 与发布页校验文件核对。
2. 打开「康游智创单机版」，用昵称注册。再次打开会提示已注册的账号，登录仍需密码。没有邮箱找回功能。
3. 从「康复训练」选择项目。已有评估结果可以转录，未知项留空。摄像头项目需要相机权限。头环项目需要另装设备驱动与 HybridBCI，在「设置」选择其主程序，开启在线采集，并让平台与游戏都使用端口 `8000`。
4. 一次启动一款游戏。退出后回到「最近 60 场记录」看详情。通过 APP 启动才能把场次关联到登录账号。

## 数据保存与备份

| 内容 | 路径 |
| --- | --- |
| 程序和游戏 | `%LOCALAPPDATA%\Programs\KangyouBCI` |
| 账号、评估和场次 | `%LOCALAPPDATA%\KangyouBCI\Standalone\Data\training.sqlite3` |
| 暂未写入的采样 | 同一数据目录下的 `pending` |

注册和登录由 [本地服务](service.py) 处理，密码使用随机盐和 scrypt 保存为哈希。数据库文件本身未加密。训练采样按场次和序号去重。服务启动时读取 [表结构](../sql/sqlite/schema.sql) 和 [汇总视图](../sql/sqlite/review.sql)，处理未完成的记录。单机版不上传云端，也不与 MySQL 自动互通。

在「设置」打开数据目录。先退出游戏与 APP，再备份整个 `Data` 文件夹。卸载程序只清理安装清单中的程序文件，数据目录留在当前 Windows 账户中。给另一台电脑安装时只需分享安装程序和校验值。

## 从源码构建

以下步骤供开发者使用。请在全新工作目录操作，避免带入旧配置、日志或用户记录。原始游戏压缩包由 Git LFS 管理，先按[下载说明](../releases/README.md)验证六个包。

| 环境 | 作用 |
| --- | --- |
| Windows x64、标准 64 位 CPython 3.13 | 需要完整的 `Lib` 和 `DLLs` 目录，用于打包 Python 与 SQLite |
| Unity 2022.3.62f2c1 的 Mono 工具链 | 编译五款游戏的采集组件 |
| Node.js、.NET Framework 4.8 | 检查桌面脚本，使用系统 C# 编译器生成安装程序 |
| Visual Studio 2022 的 x64 运行库 | 将可再分发的 `Microsoft.VC143.CRT` 目录放在 `standalone/inputs/`，或设置 `KY_CRT_DIR` 指向该目录 |

按[构建变量与游戏目录](../rehab-sync/README.md#从源码部署)准备桌面 2.14 原包、游戏和 Unity。仅生成单机版时，复用联机版的资源准备流程，无需创建 MySQL 数据库或配置数据库口令。请在仓库根目录运行以下命令。

```powershell
Set-Location rehab-sync
python prepare.py copy sensors app
Set-Location ..\standalone
python build.py engine
python pack.py
```

[build.py](build.py) 从构建好的资源创建 `out/App`，使用单机版 [桌面入口](main.js) 和本地服务。[pack.py](pack.py) 编译 [安装程序](Setup.cs)，逐项写入文件校验值，并在 `installer/` 生成可执行文件和 `SHA256SUMS.txt`。打包前核对第三方程序、运行库、模型和资源的再分发许可。

## 开发测试

在 `standalone` 目录执行。测试创建临时账号，检查注册、重复注册、重新打开、登录和账号隔离，再依次启动五款游戏并检查运行中的采样数。测试使用后台运行模式，传感器精度需要另行用设备验证。

```powershell
python qa.py out/App games
Get-FileHash .\installer\Kangyou-Standalone-1.0.0-x64.exe -Algorithm SHA256
```
