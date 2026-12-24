# 康游智创 · 单机版 1.2.0 与 APP 2.14.2

**[单机安装版 1.2.0](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-Standalone-1.2.0-x64.exe)　·　[APP 解压版 2.14.2](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/download/v1.2.0/Kangyou-APP-2.14.2-x64.zip)　·　[五款独立游戏](https://github.com/YingNova/multimodal-bci-vr-rehab/releases/tag/v1.2.0)**

## 交付源码

文件直接从两个最终发布包读取。相同文件放在 [shared](shared/) 中，差异文件按 [APP](APP/) 与 [Standalone](Standalone/) 分开存放。相对路径与发布包对应。合并时先用 shared，再叠加所选版本。运行库、图标、字体、模型和游戏二进制随发行附件分发。

| 入口 | 作用 |
| --- | --- |
| [本机服务](shared/runtime/service.py) · [档案与问卷](shared/runtime/clinic.py) | 身份、训练场次、游戏启动、就诊与自评 |
| [基础表](shared/runtime/schema.sql) · [档案表](shared/runtime/clinic.sql) · [复盘视图](shared/runtime/review.sql) | 当前版本 SQLite 结构 |
| [界面与交互](shared/resources/app/app/care.js) · [脑电文件处理](shared/resources/app/app/eeg.js) | 训练入口、医生档案、进度图和脑电导入 |
| [维护文件](authoring/) | 安装器、采集组件、演示数据生成与界面模块 |
| [使用说明](使用说明.txt) | 自选路径、登录、演示数据与备份 |

## 校验

将本版两个发布文件放在同一目录。在此目录下运行以下命令，最后一个参数为发布文件所在目录。校验程序使用 Python 3.10 或更新版本的标准库，分别比对发布包、清单和仓库文件。它不会运行安装程序。

```powershell
python -X utf8 verify-source.py "D:\Downloads"
```

[源码索引](files.json) 保存原始相对路径和文件摘要。演示文件来自测试样例。请不要在源码目录保存真实数据、API 密钥或用户配置。Unity 发布目录只包含构建成品，完整 Unity 编辑器工程不在这次发布范围内。

[公开体验版维护与测试](preview-src/) · 体验版使用独立代码，与上述两个正式版本分开编译和发布。
