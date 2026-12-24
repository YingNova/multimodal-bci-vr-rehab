# 康复游戏演示与 Windows 原包

**[观看康复游戏演示](rehab-app-demo.mp4)**　·　[APP 操作演示](../media/APP-demo.mp4)　·　[游戏视频校验值](VIDEO-SHA256SUMS.txt)

若视频页无法在线预览，选择 **Download raw file** 下载后播放。

## 最新桌面程序与游戏

**[单机安装版 1.2.0](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-Standalone-1.2.0-x64.exe)　·　[APP 解压版 2.14.2](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-APP-2.14.2-x64.zip)　·　[五款独立游戏](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/tag/v1.2.0)**

两套桌面程序已内置全部五项训练。只需单独运行游戏时，可下载下表中的 ZIP 并完整解压。请保留同目录的运行库与数据文件夹。单独启动不绑定 APP 账号。

| 独立游戏 | Windows x64 下载 | 解压后入口 |
| --- | --- | --- |
| 大臂时钟 | [arm-skyclock-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/arm-skyclock-windows.zip) | `SkyClock Arm Rehab.exe` |
| 前臂旋前旋后 | [forearm-rotation-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/forearm-rotation-windows.zip) | `XuanQianXuanHou.exe` |
| 对指康复 | [finger-hands-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/finger-hands-windows.zip) | `HandsRehab2.exe` |
| 脑机注意力与头动康复 | [brain-only-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/brain-only-windows.zip) | `BrainRehab2.exe` |
| 多模态融合康复 | [spring-multimodal-bci-windows.zip](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/spring-multimodal-bci-windows.zip) | `SpringRehab.exe` |

[核对本版 7 个文件的 SHA-256](SHA256SUMS-v1.2.0.txt) · [安装说明](../README.md#安装与运行)

## 历史原包与构建依赖

以下为旧版构建使用的 6 个 LFS 文件。旧版前臂入口为 BilibiliChangjingStudy.exe，新版使用 XuanQianXuanHou.exe。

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
git clone https://github.com/YingNova/multimodal-bci-vr-rehab.git
Set-Location multimodal-bci-vr-rehab
git lfs pull
.\releases\verify-download.ps1
```

[校验脚本](verify-download.ps1) 只读检查每个 ZIP 的 SHA-256、压缩包目录和可执行文件。也可以从上表单独下载，再与 [SHA256SUMS.txt](SHA256SUMS.txt) 对照。

## 运行

将每个 ZIP 解压到独立文件夹。保留同目录的 `*_Data`、`MonoBleedingEdge` 和相关库文件，从表中对应的程序启动。APP 原包包含 `2.14APP②` 目录。若要将训练绑定账号，请从联机版或单机版的「康复训练」启动游戏。

动作识别需要摄像头和权限。使用真实头环时先按[脑控接入说明](../bridge/README.md)运行 HybridBCI。这里保存的是编译成品，Unity 编辑器工程另行管理。
