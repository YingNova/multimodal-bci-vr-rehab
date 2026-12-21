-- Additive schema for MySQL 8. Dates are UTC. Keep old accounts, clinical data and reports intact.
CREATE TABLE IF NOT EXISTS rehab_account (
 id CHAR(32) PRIMARY KEY,
 username VARCHAR(64) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 email VARCHAR(254),
 role ENUM('patient','doctor','caregiver','admin') NOT NULL,
 legacy_kind VARCHAR(20),
 legacy_id VARCHAR(32),
 created_at DATETIME(3) NOT NULL,
 last_login_at DATETIME(3),
 UNIQUE KEY legacy_identity (legacy_kind,legacy_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS rehab_auth_event (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 account_id CHAR(32) NOT NULL,
 event_type ENUM('register','login','migrate') NOT NULL,
 occurred_at DATETIME(3) NOT NULL,
 KEY account_time(account_id,occurred_at),
 FOREIGN KEY (account_id) REFERENCES rehab_account(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS rehab_assessment (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 account_id CHAR(32) NOT NULL,
 affected_side ENUM('left','right','both','unknown') NOT NULL,
 arm_stage TINYINT,
 hand_stage TINYINT,
 fma_ue TINYINT,
 assessed_on DATE,
 recorded_at DATETIME(3) NOT NULL,
 source VARCHAR(32) NOT NULL DEFAULT 'user_transcribed',
 CHECK(arm_stage BETWEEN 1 AND 6), CHECK(hand_stage BETWEEN 1 AND 6),
 CHECK(fma_ue BETWEEN 0 AND 66),
 KEY account_time(account_id,recorded_at),
 UNIQUE KEY assessment_owner(id,account_id),
 FOREIGN KEY (account_id) REFERENCES rehab_account(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS rehab_session (
 id CHAR(32) PRIMARY KEY,
 account_id CHAR(32) NOT NULL,
 assessment_id BIGINT,
 game ENUM('arm','forearm','hand','brain','fusion') NOT NULL,
 assistance ENUM('unknown','independent','assisted','supported') NOT NULL,
 pain_before TINYINT, fatigue_before TINYINT,
 pain_after TINYINT, fatigue_after TINYINT,
 started_at DATETIME(3) NOT NULL, ended_at DATETIME(3),
 state ENUM('starting','running','closed','interrupted','launch_failed') NOT NULL,
 last_seq INT UNSIGNED NOT NULL DEFAULT 0,
 sample_count INT UNSIGNED NOT NULL DEFAULT 0,
 valid_count INT UNSIGNED NOT NULL DEFAULT 0,
 practice_count INT UNSIGNED NOT NULL DEFAULT 0,
 CHECK(pain_before BETWEEN 0 AND 10), CHECK(fatigue_before BETWEEN 0 AND 10),
 CHECK(pain_after BETWEEN 0 AND 10), CHECK(fatigue_after BETWEEN 0 AND 10),
 KEY account_game_time(account_id,game,started_at), KEY account_time(account_id,started_at),
 FOREIGN KEY (account_id) REFERENCES rehab_account(id),
 FOREIGN KEY (assessment_id,account_id) REFERENCES rehab_assessment(id,account_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS rehab_sample (
 session_id CHAR(32) NOT NULL,
 seq INT UNSIGNED NOT NULL,
 captured_at DATETIME(3) NOT NULL,
 received_at DATETIME(3) NOT NULL,
 elapsed_ms BIGINT UNSIGNED NOT NULL,
 event_type ENUM('ready','sample','exit') NOT NULL,
 practice BOOLEAN NOT NULL, signal_valid BOOLEAN NOT NULL,
 metrics JSON NOT NULL,
 PRIMARY KEY (session_id,seq),
 KEY session_time(session_id,captured_at),
 FOREIGN KEY (session_id) REFERENCES rehab_session(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW rehab_latest AS
SELECT s.id AS session_id,s.account_id,s.game,s.state,s.started_at,s.ended_at,
       a.affected_side,a.arm_stage,a.hand_stage,a.fma_ue,s.sample_count,s.valid_count,
       p.seq,p.captured_at,p.practice,p.signal_valid,p.metrics
FROM rehab_session s
LEFT JOIN rehab_assessment a ON a.id=s.assessment_id
LEFT JOIN rehab_sample p ON p.session_id=s.id AND p.seq=s.last_seq;
