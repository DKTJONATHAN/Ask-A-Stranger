PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK(length(text) BETWEEN 10 AND 280),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','hidden','removed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_questions_discovery ON questions(status, created_at);
CREATE INDEX IF NOT EXISTS idx_questions_owner ON questions(owner_id, created_at);

CREATE TABLE IF NOT EXISTS answers (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  answerer_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK(length(text) BETWEEN 2 AND 1200),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(question_id, answerer_id)
);
CREATE INDEX IF NOT EXISTS idx_answers_question ON answers(question_id, created_at);
CREATE INDEX IF NOT EXISTS idx_answers_participant ON answers(answerer_id, question_id);

CREATE TABLE IF NOT EXISTS skips (
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  skipped_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(participant_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_skips_expiry ON skips(skipped_at);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  target_kind TEXT NOT NULL CHECK(target_kind IN ('question','answer')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);