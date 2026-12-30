-- ============================================================================
-- MIGRATION 003: NẠP CẤU HÌNH MẶC ĐỊNH CHO MODULE CÀI ĐẶT (system_configs)
-- Additive only (ON CONFLICT DO NOTHING)
-- [NHÓM A]: Khi bật bảng user_settings, chuyển cài đặt cá nhân sang user_settings
-- ============================================================================

BEGIN;

INSERT INTO system_configs (key, value, description) VALUES
    ('profile_display_name', 'Minh Anh', 'Tên hiển thị học viên (chế độ Preview chưa bật Nhóm A)'),
    ('current_semester', 'Học kỳ I, 2026 – 2027', 'Học kỳ hiện tại hiển thị trên thanh header'),
    ('weekly_goal_minutes', '480', 'Mục tiêu thời gian học mỗi tuần tính bằng phút (mặc định 8 giờ)'),
    ('ui_theme', 'light', 'Chế độ giao diện (light | dark)'),
    ('ui_language', 'vi', 'Ngôn ngữ hiển thị (vi | en)'),
    ('daily_reminder_enabled', 'true', 'Bật/tắt nhắc học hằng ngày'),
    ('daily_reminder_time', '19:00', 'Giờ nhắc học hằng ngày (HH:mm)'),
    ('flashcard_reminder_enabled', 'true', 'Bật/tắt nhắc ôn tập Flashcard đến hạn')
ON CONFLICT (key) DO NOTHING;

COMMIT;
