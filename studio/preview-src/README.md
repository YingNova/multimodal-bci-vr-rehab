# 公开体验版维护

此目录只依赖 [open/](open/) 中独立编写的模拟界面、五个玩法、安装器和说明文件。无需读取设备接入版源码、数据库、Unity DLL 或原始数据。任何版本的正式程序都不能直接复制到公开发布目录。

在 Windows x64 上使用 .NET Framework 4.8 的 C# 编译器和 Python 3.10 或以上版本，在本目录运行下列命令。

    python -X utf8 make-public.py compile pack
    python -X utf8 make-public.py test installed

打包时先编译五个独立游戏，再把五个摘要编入启动器。安装程序内嵌免安装 ZIP 并检查 ZIP 摘要。重新编译后要整套更新，校验值可能与上一次构建不同。重复测试新构建时请使用新的空输出目录。

只从 public-assets 中选择校验表列出的七个文件以及 SHA256SUMS.txt，共八项。不要发布 install-test、checks、正式桌面包或工作目录。公开版本见 [GitHub Releases](https://github.com/YingNova/multimodal-bci-vr-rehab-demo/releases/tag/v1.2.0-demo)。
