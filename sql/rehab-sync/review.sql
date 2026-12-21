-- Session rollup for DataGrip. Only paired consecutive valid samples contribute observed seconds.
-- Cumulative game counters are peaks within this launch, never sums across frames.
CREATE OR REPLACE SQL SECURITY INVOKER VIEW rehab_session_review AS
SELECT s.id AS session_id,s.account_id,s.game,s.started_at,s.ended_at,s.state,
       a.assessed_on,a.affected_side,a.arm_stage,a.hand_stage,a.fma_ue,s.assistance,
       s.pain_before,s.pain_after,s.fatigue_before,s.fatigue_after,
       s.sample_count,s.practice_count,s.valid_count,
       CASE WHEN s.sample_count>s.practice_count THEN ROUND(100*s.valid_count/(s.sample_count-s.practice_count),1) END AS signal_pct,
       COALESCE(v.observed_seconds,0) AS observed_seconds,
       v.left_arm_peak_deg,v.right_arm_peak_deg,v.trunk_lean_peak_deg,v.arm_success_peak,
       v.left_pronation_peak,v.right_pronation_peak,v.left_supination_peak,v.right_supination_peak,
       v.left_hand_score_peak,v.right_hand_score_peak,v.attention_avg,v.head_tilt_abs_peak_deg,
       v.fusion_steps
FROM rehab_session s
LEFT JOIN rehab_assessment a ON a.id=s.assessment_id
LEFT JOIN (
  SELECT p.session_id,
    ROUND(SUM(CASE WHEN z.seq IS NOT NULL AND p.elapsed_ms>=z.elapsed_ms
        AND p.elapsed_ms<=z.elapsed_ms+1500 THEN p.elapsed_ms-z.elapsed_ms ELSE 0 END)/1000,2) AS observed_seconds,
    ROUND(MAX(IF(p.metrics->>'$.arm_side'='left',p.metrics->>'$.arm_Angle'+0,NULL)),1) AS left_arm_peak_deg,
    ROUND(MAX(IF(p.metrics->>'$.arm_side'='right',p.metrics->>'$.arm_Angle'+0,NULL)),1) AS right_arm_peak_deg,
    ROUND(MAX(p.metrics->>'$.arm_Lean'+0),1) AS trunk_lean_peak_deg,
    MAX(p.metrics->>'$.arm_Score'+0) AS arm_success_peak,
    MAX(p.metrics->>'$.forearm_leftPronationCorrectCount'+0) AS left_pronation_peak,
    MAX(p.metrics->>'$.forearm_rightPronationCorrectCount'+0) AS right_pronation_peak,
    MAX(p.metrics->>'$.forearm_leftSupinationCorrectCount'+0) AS left_supination_peak,
    MAX(p.metrics->>'$.forearm_rightSupinationCorrectCount'+0) AS right_supination_peak,
    MAX(IF(p.metrics->>'$.hand_side'='left',p.metrics->>'$.hand_currentScore'+0,NULL)) AS left_hand_score_peak,
    MAX(IF(p.metrics->>'$.hand_side'='right',p.metrics->>'$.hand_currentScore'+0,NULL)) AS right_hand_score_peak,
    ROUND(AVG(p.metrics->>'$.bci_Attention'+0),1) AS attention_avg,
    ROUND(MAX(ABS(p.metrics->>'$.bci_BankDegrees'+0)),1) AS head_tilt_abs_peak_deg,
    GROUP_CONCAT(DISTINCT p.metrics->>'$.fusion_Step' ORDER BY p.metrics->>'$.fusion_Step') AS fusion_steps
  FROM rehab_sample p
  LEFT JOIN rehab_sample z ON z.session_id=p.session_id AND z.seq=p.seq-1
     AND z.signal_valid=1 AND z.practice=0 AND z.event_type='sample'
  WHERE p.signal_valid=1 AND p.practice=0 AND p.event_type='sample'
  GROUP BY p.session_id
) v ON v.session_id=s.id;
