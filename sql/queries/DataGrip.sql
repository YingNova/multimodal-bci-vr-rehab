-- 康游智创联机版 · 只读查询
-- DataGrip 连接本机 MySQL，刷新 stroke_rehab_game。运行中重复执行第 1 段，查看 seq 和 sample_count。
-- 时间存为 UTC。+08:00 仅用于此查询的显示。
USE stroke_rehab_game;

-- 1. 正在启动或训练的场次。进程已退出时此处为空。
SELECT LEFT(session_id,8) AS 场次, LEFT(account_id,8) AS 账号标识, game AS 游戏,
       state AS 状态, seq AS 最新序号, sample_count AS 已采样,valid_count AS 信号有效,
       CONVERT_TZ(captured_at,'+00:00','+08:00') AS 最近采样,
       TIMESTAMPDIFF(SECOND,captured_at,UTC_TIMESTAMP(3)) AS 距今秒数,
       practice AS 练习,signal_valid AS 当前有效,metrics AS 当前指标
FROM rehab_latest WHERE state IN ('starting','running') ORDER BY started_at DESC;

-- 2. 最近注册、登录或原库首次迁入。默认不显示邮箱、口令和用户名。
SELECT LEFT(e.account_id,8) AS 账号标识,a.role AS 角色,e.event_type AS 事件,
       CONVERT_TZ(e.occurred_at,'+00:00','+08:00') AS 时间
FROM rehab_auth_event e JOIN rehab_account a ON a.id=e.account_id
ORDER BY e.id DESC LIMIT 30;

-- 3. 最近训练概要。信号有效量只反映输入质量，不能解释为训练次数或康复效果。
SELECT session_id, LEFT(account_id,8) AS 账号标识, game,state,
       CONVERT_TZ(started_at,'+00:00','+08:00') AS 启动时间,
       affected_side,arm_stage,hand_stage,assessed_on,fma_ue,assistance,
       pain_before,pain_after,fatigue_before,fatigue_after,
       sample_count,practice_count,valid_count,observed_seconds,
       left_arm_peak_deg,right_arm_peak_deg,trunk_lean_peak_deg,
       left_pronation_peak,left_supination_peak,right_pronation_peak,right_supination_peak,
       left_hand_score_peak,right_hand_score_peak,attention_avg,head_tilt_abs_peak_deg,fusion_steps
FROM rehab_session_review ORDER BY started_at DESC LIMIT 30;

-- 4. 最近一次的明细。也可改为 SET @sid = '上面查到的完整场次编号'
SET @sid = (SELECT id FROM rehab_session ORDER BY started_at DESC LIMIT 1);
SELECT seq,event_type,elapsed_ms,practice,signal_valid,
       TIMESTAMPDIFF(MICROSECOND,captured_at,received_at)/1000 AS 采集到入库毫秒,
       metrics
FROM rehab_sample WHERE session_id=@sid ORDER BY seq DESC LIMIT 40;

-- 5. 排查长时间未更新的场次。可能因失焦暂停、程序异常退出或连接中断。
SELECT session_id,game,state,started_at,captured_at,sample_count
FROM rehab_latest WHERE state IN ('starting','running')
AND TIMESTAMPDIFF(SECOND,COALESCE(captured_at,started_at),UTC_TIMESTAMP(3))>15;
