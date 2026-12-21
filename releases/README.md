# Windows 游戏与原版 APP

这里提供五个 Unity 游戏和原版桌面 APP。单机版安装程序另行分发。原版 APP 的压缩包与 SQLite 安装包用途不同。

| 压缩包 | 入口程序 | 内容 |
| --- | --- | --- |
| [arm-skyclock-windows.zip](arm-skyclock-windows.zip) | `SkyClock Arm Rehab.exe` | 大臂时钟 · 肩外展 |
| [brain-only-windows.zip](brain-only-windows.zip) | `BrainRehab2.exe` | 独立脑控飞行训练 |
| [spring-multimodal-bci-windows.zip](spring-multimodal-bci-windows.zip) | `SpringRehab.exe` | 四季多模态脑控与上肢训练整合版 |
| [finger-hands-windows.zip](finger-hands-windows.zip) | `HandsRehab2.exe` | 对指、握放训练 |
| [forearm-rotation-windows.zip](forearm-rotation-windows.zip) | `BilibiliChangjingStudy.exe` | 前臂旋前、旋后训练 |
| [kangyouzhichuang-app-2.14.zip](kangyouzhichuang-app-2.14.zip) | `2.14APP②/康游智创.exe` | 康游智创原版桌面 APP 及其游戏资源 |

## 下载与核验

**从 GitHub 下载**　仓库已开启在源码归档中包含 Git LFS 对象。登录有权限的账号，到仓库首页选择 **Code → Download ZIP** 并重新下载。先解压外层，再将需要的游戏包分别解压。旧下载中的 133 或 134 字节文件只是指针，重新解压它们无法取得程序。

**用 Git 获取**　安装 Git LFS，首次克隆使用下面的命令。已有克隆只需进入仓库目录后执行最后两行。网页下载的 ZIP 解压目录没有 Git 历史，不能直接在里面执行 `git lfs pull`。

```powershell
git lfs install
git clone https://github.com/yyq080829/multimodal-bci-vr-rehab.git
Set-Location multimodal-bci-vr-rehab
git lfs pull
.\releases\verify-download.ps1
```

[校验脚本](verify-download.ps1) 只读检查每个 ZIP 的 SHA-256、压缩包目录和可执行文件。也可以从上表单独下载，再与 [SHA256SUMS.txt](SHA256SUMS.txt) 对照。

## 运行

将每个 ZIP 解压到独立文件夹。保留同目录的 `*_Data`、`MonoBleedingEdge` 和相关库文件，从表中对应的程序启动。APP 原包包含 `2.14APP②` 目录。若要将训练绑定账号，请从联机版或单机版的「康复训练」启动游戏。

动作识别需要摄像头和权限。使用真实头环时先按[脑控接入说明](../bridge/README.md)运行 HybridBCI。这里保存的是编译成品，Unity 编辑器工程另行管理。
