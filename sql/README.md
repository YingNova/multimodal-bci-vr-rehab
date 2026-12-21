# SQL 脚本目录

[单机版](#sqlite-单机版)自动建库。维护旧库可查阅[原版六张表的字段手册](legacy/README.md)。

## MySQL 联机版

请在 MySQL 8 中选中 `stroke_rehab_game` 库，依次执行前两项。第 3 项用于查看结果。无需批量执行本目录或导入旧版数据。

| 顺序 | 脚本 | 用途 |
|---|---|---|
| 1 | [rehab-sync/schema.sql](rehab-sync/schema.sql) | 账号、认证事件、评估、训练场次、采样五张表及 `rehab_latest` 实时视图 |
| 2 | [rehab-sync/review.sql](rehab-sync/review.sql) | `rehab_session_review` 场次汇总视图，依赖第 1 项 |
| 3 | [queries/DataGrip.sql](queries/DataGrip.sql) | 查询进行中场次、登录事件、汇总与采样明细 |

也可在仓库的 `rehab-sync/` 目录运行 `python service.py --install` 自动执行前两项。安装时将按需创建新表并更新同名视图。配置说明见[联机版部署步骤](../rehab-sync/README.md#从源码部署)。

## SQLite 单机版

由内置服务首次启动时依次读取 [SQLite 建表文件](sqlite/schema.sql) 与 [SQLite 场次汇总](sqlite/review.sql)。无需在 MySQL 执行这两个文件。

## 训练数据结构

两种版本都按账号归集场次，具体字段类型与约束见各自的建表脚本。

```mermaid
erDiagram
    rehab_account ||--o{ rehab_auth_event : authenticates
    rehab_account ||--o{ rehab_assessment : has
    rehab_account ||--o{ rehab_session : starts
    rehab_assessment ||--o{ rehab_session : describes
    rehab_session ||--o{ rehab_sample : contains
```

| 表或视图 | 每行表示 | 可用于查看 |
| --- | --- | --- |
| `rehab_account` | 一个本地账号 | 用户名、角色和最近登录时间 |
| `rehab_auth_event` | 一次认证事件 | 注册和登录时间 |
| `rehab_assessment` | 一组评估背景 | 患侧、上肢及手分期、FMA-UE、评估日期 |
| `rehab_session` | 一场游戏 | 账号归属、任务、起止时间、辅助方式、疼痛与疲劳 |
| `rehab_sample` | 一条采样 | 场次、序号、信号状态、练习标记和游戏指标 |
| `rehab_latest` | 每场当前状态 | 最新序号、采样计数和信号状态 |
| `rehab_session_review` | 一场训练的汇总 | 分侧动作、练习与有效信号指标 |

## 原版脚本归档

[六张表的字段字典与关系图](legacy/README.md)

下列脚本沿用历史文件名和内容。它们与联机版分开维护。先检查目标库、脚本内容和权限，尤其是已有库中的同名对象。数据脚本和历史权限设置只在明确用途后按需使用。

- [原版 BCI.sql](legacy/BCI.sql)
- [建库、权限和索引](legacy/setup/)
- [分表结构](legacy/tables/)
- [原版数据脚本](legacy/data/)

不要将生产数据库备份、账号口令、真实用户的身份信息或训练记录存入代码仓库。导入旧数据前请在隔离环境核验来源和授权。将查询结果保存在本地受控位置。
