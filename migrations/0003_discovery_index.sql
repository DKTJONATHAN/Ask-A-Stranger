-- Align the discovery index with the active-question lookup and UUID pivot.
-- The primary-key index still supports the ID range scan; this composite index
-- lets SQLite seek directly into active questions in ID order.
CREATE INDEX IF NOT EXISTS idx_questions_status_id_owner
ON questions(status, id, owner_id);
