BEGIN;
CREATE TABLE IF NOT EXISTS care_profile(
 account TEXT PRIMARY KEY REFERENCES rehab_account(id),name TEXT, sex TEXT,
 age INTEGER CHECK(age BETWEEN 0 AND 120), diagnosis TEXT, onset TEXT,
 doctor TEXT REFERENCES rehab_account(id), updated TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS assigned ON care_profile(doctor);
CREATE TABLE IF NOT EXISTS care_visit(
 id INTEGER PRIMARY KEY,account TEXT NOT NULL REFERENCES rehab_account(id),
 doctor TEXT NOT NULL REFERENCES rehab_account(id),day TEXT NOT NULL,
 arm INTEGER CHECK(arm BETWEEN 1 AND 6),hand INTEGER CHECK(hand BETWEEN 1 AND 6),
 fma INTEGER CHECK(fma BETWEEN 0 AND 66),notes TEXT,created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS visit_date ON care_visit(account,day DESC,id DESC);
CREATE TABLE IF NOT EXISTS care_followup(
 visit INTEGER PRIMARY KEY REFERENCES care_visit(id), due TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS care_quiz(
 id INTEGER PRIMARY KEY,account TEXT NOT NULL REFERENCES rehab_account(id),
 created TEXT NOT NULL, answers TEXT NOT NULL CHECK(json_valid(answers) AND json_array_length(answers)=10),
 score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 40),level TEXT NOT NULL, game TEXT,rev INTEGER DEFAULT 1);
CREATE INDEX IF NOT EXISTS quiz_by_user ON care_quiz(account,id DESC);
COMMIT;
