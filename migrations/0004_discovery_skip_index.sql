-- Reverse lookup index for the discovery skip exclusion.
CREATE INDEX IF NOT EXISTS idx_skips_question_participant
ON skips(question_id, participant_id);
