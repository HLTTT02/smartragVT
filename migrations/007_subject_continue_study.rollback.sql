-- Rollback Migration 007
ALTER TABLE subjects
  DROP CONSTRAINT IF EXISTS chk_subjects_last_page_positive,
  DROP COLUMN IF EXISTS last_page,
  DROP COLUMN IF EXISTS last_document_id;
