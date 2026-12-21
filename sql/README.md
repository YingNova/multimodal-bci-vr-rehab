# SQL 脚本目录

**只使用五项训练联机版**，请在 MySQL 8 中选中 `stroke_rehab_game` 库，依次执行前两项。第 3 项用于查看结果。无需批量执行本目录或导入旧版数据。

| 顺序 | 脚本 | 用途 |
|---|---|---|
| 1 | [rehab-sync/schema.sql](rehab-sync/schema.sql) | 账号、认证事件、评估、训练场次、采样五张表及 `rehab_latest` 实时视图 |
| 2 | [rehab-sync/review.sql](rehab-sync/review.sql) | `rehab_session_review` 场次汇总视图，依赖第 1 项 |
| 3 | [queries/DataGrip.sql](queries/DataGrip.sql) | 查询进行中场次、登录事件、汇总与采样明细 |

也可在仓库的 `rehab-sync/` 目录运行 `python service.py --install` 自动执行前两项。安装时将按需创建新表并更新同名视图。配置说明见[联机版部署步骤](../rehab-sync/README.md#从源码部署)。

## 原版脚本归档

下列脚本沿用历史文件名和内容。它们与联机版分开维护。先检查目标库、脚本内容和权限，尤其是已有库中的同名对象。数据脚本和历史权限设置只在明确用途后按需使用。

- [原版 BCI.sql](legacy/BCI.sql)
- [建库、权限和索引](legacy/setup/)
- [分表结构](legacy/tables/)
- [原版数据脚本](legacy/data/)

不要将生产数据库备份、账号口令、真实用户的身份信息或训练记录存入代码仓库。导入旧数据前请在隔离环境核验来源和授权。将查询结果保存在本地受控位置。

## 原始文件索引

| 原根目录文件 | 现在的位置 |
|---|---|
| `BCI.sql` | [legacy/BCI.sql](legacy/BCI.sql) |
| `doctor.sql` | [legacy/tables/doctor.sql](legacy/tables/doctor.sql) |
| `escort_info.sql` | [legacy/tables/escort_info.sql](legacy/tables/escort_info.sql) |
| `game_level_connfig.sql` | [legacy/tables/game_level_connfig.sql](legacy/tables/game_level_connfig.sql) |
| `patient_info.sql` | [legacy/tables/patient_info.sql](legacy/tables/patient_info.sql) |
| `stage_assesment.sql` | [legacy/tables/stage_assesment.sql](legacy/tables/stage_assesment.sql) |
| `train_real_time_data.sql` | [legacy/tables/train_real_time_data.sql](legacy/tables/train_real_time_data.sql) |
| `医生数据.sql` | [legacy/data/医生数据.sql](legacy/data/医生数据.sql) |
| `患者数据.sql` | [legacy/data/患者数据.sql](legacy/data/患者数据.sql) |
| `插入游戏关卡配置数据.sql` | [legacy/data/插入游戏关卡配置数据.sql](legacy/data/插入游戏关卡配置数据.sql) |
| `数据库初始化.sql` | [legacy/setup/数据库初始化.sql](legacy/setup/数据库初始化.sql) |
| `权限设置.sql` | [legacy/setup/权限设置.sql](legacy/setup/权限设置.sql) |
| `索引创建.sql` | [legacy/setup/索引创建.sql](legacy/setup/索引创建.sql) |
| `训练数据.sql` | [legacy/data/训练数据.sql](legacy/data/训练数据.sql) |
| `阶段评估数据.sql` | [legacy/data/阶段评估数据.sql](legacy/data/阶段评估数据.sql) |
| `陪同人员数据.sql` | [legacy/data/陪同人员数据.sql](legacy/data/陪同人员数据.sql) |
