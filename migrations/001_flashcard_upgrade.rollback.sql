-- ============================================================================
-- ROLLBACK MIGRATION 001: HOÀN TÁC NÂNG CẤP FLASHCARD
-- Cảnh báo: Chỉ chạy khi thực sự muốn gỡ các cột/index/config của Migration 001
-- ============================================================================

BEGIN;

DELETE FROM system_configs
WHERE key IN (
    'flashcard_daily_new_limit',
    'flashcard_daily_review_limit',
    'flashcard_daily_goal',
    'flashcard_leech_threshold',
    'flashcard_mastered_interval_days'
);

DROP INDEX IF EXISTS idx_flashcards_tags_gin;
DROP INDEX IF EXISTS idx_flashcards_subject_state;
DROP INDEX IF EXISTS idx_flashcards_subject_due;

ALTER TABLE flashcard_reviews
    DROP COLUMN IF EXISTS prev_ease_factor,
    DROP COLUMN IF EXISTS prev_interval_days,
    DROP COLUMN IF EXISTS duration_ms;

ALTER TABLE flashcards
    DROP COLUMN IF EXISTS created_at,
    DROP COLUMN IF EXISTS order_index,
    DROP COLUMN IF EXISTS image_url,
    DROP COLUMN IF EXISTS source,
    DROP COLUMN IF EXISTS tags,
    DROP COLUMN IF EXISTS card_type,
    DROP COLUMN IF EXISTS is_leech,
    DROP COLUMN IF EXISTS lapses,
    DROP COLUMN IF EXISTS state;

COMMIT;
