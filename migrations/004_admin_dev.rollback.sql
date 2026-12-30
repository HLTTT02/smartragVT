-- ============================================================================
-- ROLLBACK MIGRATION 004: HẠ TẦNG QUẢN TRỊ ADMIN
-- ============================================================================

DELETE FROM system_configs
WHERE key IN ('ai_usage_retention_days', 'rag_max_context_chars');

DROP INDEX IF EXISTS idx_support_tickets_category_status;
DROP INDEX IF EXISTS idx_admin_audit_logs_action_time;
DROP INDEX IF EXISTS idx_ai_usage_logs_model_time;
DROP INDEX IF EXISTS idx_ai_usage_logs_status_time;
DROP INDEX IF EXISTS idx_documents_status_created;
DROP INDEX IF EXISTS idx_documents_not_deleted;

ALTER TABLE documents
    DROP COLUMN IF EXISTS deleted_at;
