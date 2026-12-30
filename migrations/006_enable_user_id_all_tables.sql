-- ============================================================================
-- MIGRATION 006: BỔ SUNG CỘT user_id & INDEX CHO TOÀN BỘ 12 BẢNG HỌC TẬP/QUẢN TRỊ
-- 100% additive & idempotent — giữ nguyên dữ liệu cũ (user_id = NULL)
-- ============================================================================

-- 1. subjects
ALTER TABLE subjects
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE subjects DROP CONSTRAINT IF EXISTS uq_subjects_name;
CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_user_name_idx
    ON subjects (user_id, name) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subjects_user ON subjects(user_id);

-- 2. documents
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_documents_user_subject ON documents(user_id, subject_id);

-- 3. document_annotations
ALTER TABLE document_annotations
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_annotations_doc_user_page
    ON document_annotations(document_id, user_id, page_number);

-- 4. document_bookmarks
ALTER TABLE document_bookmarks
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_bookmarks_doc_user_page
    ON document_bookmarks(document_id, user_id, page_number);

-- 5. chat_sessions
ALTER TABLE chat_sessions
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_subject ON chat_sessions(user_id, subject_id);

-- 6. flashcards
ALTER TABLE flashcards
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_flashcards_user_review ON flashcards(user_id, next_review_at);

-- 7. flashcard_reviews
ALTER TABLE flashcard_reviews
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_user_time ON flashcard_reviews(user_id, reviewed_at DESC);

-- 8. quizzes
ALTER TABLE quizzes
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_quizzes_user ON quizzes(user_id);

-- 9. quiz_attempts
ALTER TABLE quiz_attempts
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_time ON quiz_attempts(user_id, completed_at DESC);

-- 10. study_sessions
ALTER TABLE study_sessions
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_time ON study_sessions(user_id, started_at DESC);

-- 11. ai_usage_logs
ALTER TABLE ai_usage_logs
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_time ON ai_usage_logs(user_id, created_at DESC);

-- 12. support_tickets
ALTER TABLE support_tickets
    ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id);
