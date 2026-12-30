-- ============================================================================
-- MIGRATION 002: LƯU TRỮ BẢN ĐỒ TƯ DUY (MIND MAP) CHO CÔNG CỤ ÔN TẬP
-- Additive only: thêm mindmap_data (JSONB) & mindmap_generated_at vào documents
-- ============================================================================

BEGIN;

ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS mindmap_data JSONB,
    ADD COLUMN IF NOT EXISTS mindmap_generated_at TIMESTAMPTZ;

COMMIT;
