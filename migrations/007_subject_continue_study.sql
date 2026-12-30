-- Migration 007: Lưu vị trí đọc gần nhất theo từng môn học (last_document_id, last_page)
-- Additive & idempotent: không xóa dữ liệu hiện có.
-- Lưu ý: last_document_id không đặt FK ON DELETE SET NULL để phân biệt
-- trường hợp "tài liệu vừa đọc đã bị xóa" (Case 3) với "chưa từng mở tài liệu nào" (Case 4/5).

ALTER TABLE subjects
  ADD COLUMN IF NOT EXISTS last_document_id INT NULL,
  ADD COLUMN IF NOT EXISTS last_page INT NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_subjects_last_page_positive'
  ) THEN
    ALTER TABLE subjects
      ADD CONSTRAINT chk_subjects_last_page_positive CHECK (last_page > 0);
  END IF;
END $$;
