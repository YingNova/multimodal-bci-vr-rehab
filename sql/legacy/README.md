# 原版数据库 · 字段手册

[返回项目首页](../../README.md) · [SQL 文件目录](../README.md) · [联机版表结构](../rehab-sync/schema.sql)

原版数据库在患者、关卡和训练记录之间建立联系。要查询最近一次游戏中的采样，请使用新版 [DataGrip 查询脚本](../queries/DataGrip.sql)。下面的字段针对原版六张业务表。

| 数据库 | 字符集 | 排序规则 | 存储引擎 |
| --- | --- | --- | --- |
| `stroke_rehab_game` | `utf8mb4` | `utf8mb4_unicode_ci` | InnoDB |

## 表关系

```mermaid
erDiagram
    patient_info ||--o{ train_real_time_data : trains
    game_level_config ||--o{ train_real_time_data : configures
    patient_info ||--o{ stage_assessment : assessed
```

| 表 | 用途 | 结构脚本 |
| --- | --- | --- |
| `patient_info` | 患者基本信息 | [查看 SQL](tables/patient_info.sql) |
| `game_level_config` | 游戏与关卡配置 | [查看 SQL](tables/game_level_connfig.sql) |
| `train_real_time_data` | 训练实时数据 | [查看 SQL](tables/train_real_time_data.sql) |
| `stage_assessment` | 阶段评估 | [查看 SQL](tables/stage_assesment.sql) |
| `doctor_info` | 医生信息 | [查看 SQL](tables/doctor.sql) |
| `escort_info` | 陪同人员 | [查看 SQL](tables/escort_info.sql) |

## 字段字典

下表以原有字段说明为基础。空值约束及默认值以实际部署版本的建表语句为准。历史账号字段仅作维护参考。

### 患者基本信息 · `patient_info`

| 字段 | 数据类型 | 可为空 | 默认值 | 含义 |
| --- | --- | :---: | --- | --- |
| `patient_id` | `VARCHAR(20)` | 否 | — | 患者唯一标识 |
| `patient_name` | `VARCHAR(50)` | 否 | — | 患者姓名 |
| `gender` | `CHAR(1)` | 否 | — | 性别，男/女 |
| `age` | `INT` | 否 | — | 患者年龄 |
| `affected_side` | `CHAR(1)` | 否 | — | 患侧，左/右 |
| `stroke_type` | `VARCHAR(30)` | 否 | — | 卒中类型，缺血性/出血性 |
| `admission_time` | `DATETIME` | 是 | `CURRENT_TIMESTAMP` | 康复开始时间 |
| `doctor_name` | `VARCHAR(50)` | 是 | `NULL` | 主治医生 |
| `phone` | `VARCHAR(20)` | 是 | `NULL` | 家属联系方式 |
| `remark` | `TEXT` | 是 | `NULL` | 临床备注（合并症、禁忌等） |
| `pwd` | `VARCHAR(50)` | 是 | `NULL` | 历史登录口令字段 |
| `doctor_id` | `VARCHAR(20)` | 是 | `NULL` | 医生ID |
| `username` | `VARCHAR(50)` | 是 | `NULL` | 登录账号（唯一） |
| `role` | `VARCHAR(20)` | 是 | `NULL` | 角色 |

### 游戏与关卡配置 · `game_level_config`

| 字段 | 数据类型 | 可为空 | 默认值 | 含义 |
| --- | --- | :---: | --- | --- |
| `level_id` | `INT` | 否 | — | 关卡自增ID（主键） |
| `game_name` | `VARCHAR(50)` | 否 | — | 康复游戏名称 |
| `train_part` | `VARCHAR(30)` | 否 | — | 训练部位/动作 |
| `level_name` | `VARCHAR(50)` | 否 | — | 关卡名称 |
| `target_angle` | `DECIMAL(5,2)` | 否 | — | 目标关节角度(°) |
| `angle_tolerance` | `DECIMAL(5,2)` | 是 | `5.00` | 角度容错度(°) |
| `train_duration` | `INT` | 否 | — | 单关训练时长(秒) |
| `difficulty` | `VARCHAR(10)` | 否 | — | 难度等级，简单/中等/困难 |
| `game_remark` | `VARCHAR(200)` | 是 | `NULL` | 关卡规则说明 |

### 训练实时数据 · `train_real_time_data`

| 字段 | 数据类型 | 可为空 | 默认值 | 含义 |
| --- | --- | :---: | --- | --- |
| `data_id` | `BIGINT` | 否 | — | 实时数据自增ID |
| `patient_id` | `VARCHAR(20)` | 否 | — | 患者ID |
| `level_id` | `INT` | 否 | — | 关卡ID |
| `train_time` | `DATETIME` | 是 | `CURRENT_TIMESTAMP` | 动作采集时间 |
| `shoulder_abduction` | `DECIMAL(5,2)` | 是 | `NULL` | 肩外展角度(°) |
| `elbow_extension` | `DECIMAL(5,2)` | 是 | `NULL` | 肘伸展角度(°) |
| `forearm_rotation` | `DECIMAL(5,2)` | 是 | `NULL` | 前臂旋前/旋后角度(°) |
| `action_score` | `INT` | 是 | `0` | 单动作得分(0-10) |
| `is_qualified` | `TINYINT(1)` | 是 | `0` | 动作是否达标，0=否，1=是 |
| `compensation` | `VARCHAR(50)` | 是 | `NULL` | 代偿动作，耸肩/躯干侧倾/腕屈曲/无 |
| `compensation_score` | `INT` | 是 | `100` | 代偿评分(100=无代偿，分数越低越严重) |
| `device_type` | `VARCHAR(30)` | 是 | `'AR手机'` | 数据采集设备 |
| `game_score` | `INT` | 是 | `0` | 游戏累计得分 |

### 阶段评估 · `stage_assessment`

| 字段 | 数据类型 | 可为空 | 默认值 | 含义 |
| --- | --- | :---: | --- | --- |
| `assess_id` | `INT` | 否 | — | 评估自增ID（主键） |
| `patient_id` | `VARCHAR(20)` | 否 | — | 患者ID |
| `assess_time` | `DATETIME` | 是 | `CURRENT_TIMESTAMP` | 评估时间 |
| `assess_cycle` | `VARCHAR(20)` | 否 | — | 评估周期，第1周/康复中期等 |
| `avg_shoulder_angle` | `DECIMAL(5,2)` | 是 | `NULL` | 平均肩外展角度(°) |
| `avg_elbow_angle` | `DECIMAL(5,2)` | 是 | `NULL` | 平均肘伸展角度(°) |
| `avg_forearm_angle` | `DECIMAL(5,2)` | 是 | `NULL` | 平均前臂旋转角度(°) |
| `qualified_rate` | `DECIMAL(5,2)` | 是 | `NULL` | 动作达标率(%) |
| `avg_compensation_score` | `INT` | 是 | `NULL` | 平均代偿评分 |
| `FMA_UE_score` | `INT` | 是 | `0` | FMA上肢量表评分(0-66) |
| `ARAT_score` | `INT` | 是 | `0` | ARAT上肢功能评分(0-57) |
| `doctor_evaluation` | `TEXT` | 是 | `NULL` | 医生评估意见 |
| `next_train_plan` | `TEXT` | 是 | `NULL` | 后续训练计划 |

### 医生信息 · `doctor_info`

| 字段 | 数据类型 | 可为空 | 默认值 | 含义 |
| --- | --- | :---: | --- | --- |
| `doctor_id` | `VARCHAR(20)` | 否 | — | 医生ID（主键） |
| `doctor_name` | `VARCHAR(50)` | 否 | — | 医生姓名 |
| `gender` | `CHAR(2)` | 是 | `NULL` | 性别 |
| `department` | `VARCHAR(50)` | 是 | `NULL` | 科室（如康复科） |
| `phone` | `VARCHAR(20)` | 是 | `NULL` | 手机号 |
| `username` | `VARCHAR(50)` | 否 | — | 登录账号（和姓名区分） |
| `pwd` | `VARCHAR(50)` | 否 | — | 历史登录口令字段 |
| `create_time` | `DATETIME` | 是 | `CURRENT_TIMESTAMP` | 创建时间 |
| `role` | `VARCHAR(20)` | 是 | `NULL` | 角色 |

### 陪同人员 · `escort_info`

| 字段 | 数据类型 | 可为空 | 默认值 | 含义 |
| --- | --- | :---: | --- | --- |
| `escort_id` | `VARCHAR(20)` | 否 | — | 陪同人员ID（主键） |
| `escort_name` | `VARCHAR(50)` | 否 | — | 陪同人员姓名 |
| `gender` | `CHAR(2)` | 是 | `NULL` | 性别 |
| `relation` | `VARCHAR(30)` | 是 | `NULL` | 与患者关系（家属/护工等） |
| `patient_id` | `VARCHAR(20)` | 是 | `NULL` | 关联患者ID（仅存储，暂不关联） |
| `phone` | `VARCHAR(20)` | 是 | `NULL` | 手机号 |
| `username` | `VARCHAR(50)` | 否 | — | 登录账号（唯一） |
| `pwd` | `VARCHAR(50)` | 否 | — | 历史登录口令字段 |
| `create_time` | `DATETIME` | 是 | `CURRENT_TIMESTAMP` | 创建时间 |
| `role` | `VARCHAR(20)` | 是 | `NULL` | 角色 |

## 训练查询索引

| 索引 | 列 | 使用场景 |
| --- | --- | --- |
| `idx_patient_id` | `patient_id` | 按受训者查询训练记录 |
| `idx_level_id` | `level_id` | 汇总同一关卡 |
| `idx_train_time` | `train_time` | 筛选训练时段 |

## 常用查询

在本地会话设置授权范围内的 `@patient_id` 和 `@level_id`。查询不返回账号口令和联系方式。

### 最近十次采样

```sql
SELECT train_time, level_id, shoulder_abduction, forearm_rotation, action_score
FROM train_real_time_data
WHERE patient_id = @patient_id
ORDER BY train_time DESC
LIMIT 10;
```

### 指定关卡的记录数与平均分

```sql
SELECT COUNT(*) AS sample_count, AVG(action_score) AS average_score
FROM train_real_time_data
WHERE level_id = @level_id AND patient_id = @patient_id;
```

### 阶段评估

```sql
SELECT assess_time, assess_cycle, FMA_UE_score, ARAT_score, qualified_rate
FROM stage_assessment
WHERE patient_id = @patient_id
ORDER BY assess_time DESC;
```
