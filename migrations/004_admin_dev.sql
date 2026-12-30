-- ============================================================================
-- MIGRATION 004: HẠ TẦNG QUẢN TRỊ ADMIN (CHẾ ĐỘ DEV KHÔNG ĐĂNG NHẬP - NHÓM A TẮT)
-- Nguyên tắc: 100% additive, idempotent, không xóa dữ liệu, giữ quy ước [NHÓM A]
-- ============================================================================

-- 1. Hỗ trợ XÓA MỀM tài liệu trong khu vực Admin (quyết định người dùng #2)
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

COMMENT ON COLUMN documents.deleted_at IS 'Thời điểm xóa mềm tài liệu (NULL = đang hoạt động, khác NULL = đã ẩn trong thùng rác Admin).';

-- 2. Chỉ mục tối ưu lọc & phân trang cho khu vực Admin
-- [NHÓM A] CREATE INDEX IF NOT EXISTS idx_documents_user_not_deleted ON documents(user_id, created_at DESC) WHERE deleted_at IS NULL;
-- [TẠM THAY]
CREATE INDEX IF NOT EXISTS idx_documents_not_deleted
    ON documents(created_at DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_documents_status_created
    ON documents(processing_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_status_time
    ON ai_usage_logs(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_model_time
    ON ai_usage_logs(model_name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action_time
    ON admin_audit_logs(action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_category_status
    ON support_tickets(category, status, created_at DESC);

-- 3. Bổ sung 2 khóa cấu hình hệ thống mặc định (không ghi đè giá trị đang có)
INSERT INTO system_configs (key, value, description) VALUES
    ('ai_usage_retention_days', '90', 'Số ngày lưu giữ nhật ký gọi AI (ai_usage_logs) trước khi dọn định kỳ'),
    ('rag_max_context_chars', '18000', 'Số ký tự ngữ cảnh tối đa đưa vào prompt AI cho Tóm tắt / Quiz / Mindmap')
ON CONFLICT (key) DO NOTHING;
