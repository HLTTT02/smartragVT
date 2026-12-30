-- ============================================================================
-- MIGRATION 001: NÂNG CẤP HỆ THỐNG FLASHCARD (SM-2 SPACED REPETITION)
-- Chế độ: Additive only (chỉ thêm cột/index/config, KHÔNG xóa bảng/dữ liệu cũ)
-- Quy ước: -- [NHÓM A] (bật khi có users) | -- [TẠM THAY] (dùng khi tắt Nhóm A)
-- ============================================================================

BEGIN;

-- 1. Mở rộng bảng flashcards
ALTER TABLE flashcards
    ADD COLUMN IF NOT EXISTS state VARCHAR(20) NOT NULL DEFAULT 'NEW'
        CHECK (state IN ('NEW', 'LEARNING', 'REVIEW', 'MASTERED')),
    ADD COLUMN IF NOT EXISTS lapses INT NOT NULL DEFAULT 0
        CHECK (lapses >= 0),
    ADD COLUMN IF NOT EXISTS is_leech BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS card_type VARCHAR(20) NOT NULL DEFAULT 'BASIC'
        CHECK (card_type IN ('BASIC', 'CLOZE', 'REVERSED')),
    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'MANUAL'
        CHECK (source IN ('MANUAL', 'AI')),
    ADD COLUMN IF NOT EXISTS image_url TEXT,
    ADD COLUMN IF NOT EXISTS order_index INT NOT NULL DEFAULT 1
        CHECK (order_index > 0),
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Backfill trạng thái (state) cho các thẻ cũ đã từng ôn (idempotent)
UPDATE flashcards
SET state = CASE
    WHEN interval_days >= 21 THEN 'MASTERED'
    WHEN repetitions >= 2 THEN 'REVIEW'
    WHEN last_reviewed_at IS NOT NULL THEN 'LEARNING'
    ELSE 'NEW'
END
WHERE state = 'NEW' AND last_reviewed_at IS NOT NULL;

-- 2. Mở rộng bảng flashcard_reviews (log chi tiết mỗi lần ôn)
ALTER TABLE flashcard_reviews
    ADD COLUMN IF NOT EXISTS duration_ms INT
        CHECK (duration_ms > 0),
    ADD COLUMN IF NOT EXISTS prev_interval_days INT
        CHECK (prev_interval_days >= 0),
    ADD COLUMN IF NOT EXISTS prev_ease_factor REAL
        CHECK (prev_ease_factor >= 1.3);

-- 3. Bổ sung chỉ mục tối ưu hàng đợi học, tiến độ & lọc tag
-- [NHÓM A] CREATE INDEX IF NOT EXISTS idx_flashcards_user_subject_due ON flashcards(user_id, subject_id, next_review_at);
-- [TẠM THAY]
CREATE INDEX IF NOT EXISTS idx_flashcards_subject_due
    ON flashcards(subject_id, next_review_at);

-- [NHÓM A] CREATE INDEX IF NOT EXISTS idx_flashcards_user_subject_state ON flashcards(user_id, subject_id, state);
-- [TẠM THAY]
CREATE INDEX IF NOT EXISTS idx_flashcards_subject_state
    ON flashcards(subject_id, state);

CREATE INDEX IF NOT EXISTS idx_flashcards_tags_gin
    ON flashcards USING gin (tags);

-- 4. Cấu hình học Flashcard mặc định trong system_configs
-- [NHÓM A]: Khi bật user_settings, chuyển giới hạn cá nhân sang bảng user_settings
INSERT INTO system_configs (key, value, description) VALUES
    ('flashcard_daily_new_limit', '20', 'Số thẻ Mới (NEW) tối đa đưa vào hàng đợi học mỗi ngày (Asia/Ho_Chi_Minh)'),
    ('flashcard_daily_review_limit', '100', 'Số thẻ đến hạn ôn tối đa mỗi ngày'),
    ('flashcard_daily_goal', '30', 'Mục tiêu số lượt ôn Flashcard mỗi ngày để tính hoàn thành & streak'),
    ('flashcard_leech_threshold', '5', 'Ngưỡng số lần quên (lapses) để gắn cờ thẻ yếu (is_leech = TRUE)'),
    ('flashcard_mastered_interval_days', '21', 'Ngưỡng interval_days tối thiểu để thẻ chuyển sang trạng thái MASTERED')
ON CONFLICT (key) DO NOTHING;

COMMIT;
