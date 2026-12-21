PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS rehab_account(
 id TEXT PRIMARY KEY,username TEXT NOT NULL,name_key TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('patient','doctor','caregiver')),
 created_at TEXT NOT NULL,last_login_at TEXT);
CREATE TABLE IF NOT EXISTS rehab_auth_event(
 id INTEGER PRIMARY KEY,account_id TEXT NOT NULL REFERENCES rehab_account(id),
 event_type TEXT NOT NULL CHECK(event_type IN('login','register')),occurred_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS auth_time ON rehab_auth_event(account_id,occurred_at);
CREATE TABLE IF NOT EXISTS rehab_assessment(
 id INTEGER PRIMARY KEY,account_id TEXT NOT NULL REFERENCES rehab_account(id),
 affected_side TEXT NOT NULL CHECK(affected_side IN('unknown','left','right','both')),
 arm_stage INTEGER CHECK(arm_stage BETWEEN 1 AND 6),hand_stage INTEGER CHECK(hand_stage BETWEEN 1 AND 6),
 fma_ue INTEGER CHECK(fma_ue BETWEEN 0 AND 66),assessed_on TEXT,recorded_at TEXT NOT NULL,
 source TEXT NOT NULL DEFAULT 'user_transcribed',UNIQUE(id,account_id));
CREATE INDEX IF NOT EXISTS assess_time ON rehab_assessment(account_id,recorded_at);
CREATE TABLE IF NOT EXISTS rehab_session(
 id TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES rehab_account(id),
 assessment_id INTEGER NOT NULL,game TEXT NOT NULL CHECK(game IN ('arm','forearm','hand','brain','fusion')),
 assistance TEXT NOT NULL,pain_before INTEGER CHECK(pain_before BETWEEN 0 AND 10),
 fatigue_before INTEGER CHECK(fatigue_before BETWEEN 0 AND 10),
 pain_after INTEGER CHECK(pain_after BETWEEN 0 AND 10),fatigue_after INTEGER CHECK(fatigue_after BETWEEN 0 AND 10),
 started_at TEXT NOT NULL,ended_at TEXT,state TEXT NOT NULL CHECK(state IN('starting','running','closed','interrupted','launch_failed')),
 last_seq INTEGER NOT NULL DEFAULT 0, sample_count INTEGER NOT NULL DEFAULT 0,
 valid_count INTEGER NOT NULL DEFAULT 0, practice_count INTEGER NOT NULL DEFAULT 0,
 FOREIGN KEY(assessment_id,account_id) REFERENCES rehab_assessment(id,account_id));
CREATE INDEX IF NOT EXISTS session_owner ON rehab_session(account_id,started_at);
CREATE TABLE IF NOT EXISTS rehab_sample(
 session_id TEXT NOT NULL REFERENCES rehab_session(id),seq INTEGER NOT NULL CHECK(seq>=1),
 captured_at TEXT NOT NULL,received_at TEXT NOT NULL,elapsed_ms INTEGER NOT NULL CHECK(elapsed_ms>=0),
 event_type TEXT NOT NULL CHECK(event_type IN ('ready','sample','exit')),
 practice INTEGER NOT NULL CHECK(practice IN (0,1)),signal_valid INTEGER NOT NULL CHECK(signal_valid IN(0,1)),
 metrics TEXT NOT NULL CHECK(json_valid(metrics)),PRIMARY KEY(session_id,seq)) WITHOUT ROWID;
CREATE VIEW IF NOT EXISTS rehab_latest AS
SELECT s.*,a.affected_side,a.arm_stage,a.hand_stage,a.fma_ue,p.captured_at,p.signal_valid,p.practice,p.metrics
FROM rehab_session s JOIN rehab_assessment a ON s.assessment_id=a.id
LEFT JOIN rehab_sample p ON p.session_id=s.id AND p.seq=s.last_seq;
PRAGMA user_version=1;
