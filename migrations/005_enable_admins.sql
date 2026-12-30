-- ============================================================================
-- MIGRATION 005: BẬT BẢNG ADMINS & LIÊN KẾT QUẢN TRỊ VIÊN (NHÓM A - PHẦN ADMIN)
-- 100% additive & idempotent — không đụng tới bảng users hay dữ liệu cũ
-- ============================================================================

CREATE TABLE IF NOT EXISTS admins (
    id                   SERIAL PRIMARY KEY,
    username             VARCHAR(100) NOT NULL CHECK (length(btrim(username)) > 0),
    email                VARCHAR(255) NOT NULL,
    password_hash        TEXT NOT NULL,
    full_name            VARCHAR(150) NOT NULL CHECK (length(btrim(full_name)) > 0),
    department           VARCHAR(100) DEFAULT 'Quản trị hệ thống',
    avatar_url           TEXT,
    status               VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                         CHECK (status IN ('ACTIVE', 'LOCKED')),
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at        TIMESTAMPTZ,
    deleted_at           TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nếu user đã tạo bảng admins trước đó chưa có cột username thì bổ sung an toàn
ALTER TABLE admins
    ADD COLUMN IF NOT EXISTS username VARCHAR(100);

UPDATE admins
SET username = split_part(email, '@', 1)
WHERE username IS NULL OR length(btrim(username)) = 0;

ALTER TABLE admins
    ALTER COLUMN username SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_admins_username
    ON admins (lower(username)) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_admins_email
    ON admins (lower(email)) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_admins_updated_at ON admins;
CREATE TRIGGER trg_admins_updated_at
    BEFORE UPDATE ON admins FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE admin_audit_logs
    ADD COLUMN IF NOT EXISTS admin_id INT REFERENCES admins(id) ON DELETE SET NULL;

ALTER TABLE support_tickets
    ADD COLUMN IF NOT EXISTS handled_by INT REFERENCES admins(id) ON DELETE SET NULL;

ALTER TABLE system_configs
    ADD COLUMN IF NOT EXISTS updated_by INT REFERENCES admins(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_time
    ON admin_audit_logs(admin_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_handled_by
    ON support_tickets(handled_by);
