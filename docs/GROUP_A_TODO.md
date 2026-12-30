# Danh sách công việc KHI BẬT NHÓM A (Users & Admins)

Tài liệu này tổng hợp mọi điểm đã đánh dấu `// [NHÓM A]` và `-- [NHÓM A]` trong mã nguồn để khi mở khóa đăng nhập/đăng ký cho học viên và quản trị viên (1 cấp Admin duy nhất ở giai đoạn đầu), chỉ cần làm theo đúng thứ tự bên dưới.

---

## Thứ tự thực thi khi bật Nhóm A

| Thứ tự | File & Vị trí | Việc cần làm |
|---|---|---|
| **1** | `models/schema.sql` & tạo `migrations/005_enable_group_a.sql` | Bỏ comment 4 bảng `users`, `user_settings`, `password_reset_otps`, `admins`; thêm cột `user_id` / `admin_id` / `handled_by` / `updated_by` và chuyển các ràng buộc `[TẠM THAY]` về `[NHÓM A]`. |
| **2** | `middlewares/admin-auth.middleware.js` | Thay thân hàm `adminAuthStub` bằng xác thực phiên/JWT đọc từ bảng `admins` (`status = 'ACTIVE' AND deleted_at IS NULL`); gắn `req.admin = { id: admin.id, name: admin.full_name, email: admin.email }`. **Giữ lại** `assertSafeAdminDevMode()` để chặn tuyệt đối dev-bypass trên production. |
| **3** | `routes/admin/index.js` & `routes/api/admin.route.js` | Thêm màn hình & API đăng nhập `/admin/login`, `/api/admin/auth/login`, `/api/admin/auth/logout`; vẫn giữ 1 middleware bảo vệ tập trung ở đầu file. |
| **4** | `models/adminAuditLog.model.js` & `services/admin.service.js` | Ghi `admin_id = req.admin.id` vào cột `admin_audit_logs.admin_id`; bỏ `detail.actor = "DEV_NO_AUTH"`. |
| **5** | `models/supportTicket.model.js` | Bổ sung `user_id` khi học viên tạo ticket (`create`) và `handled_by = req.admin.id` khi Admin phản hồi (`update`). |
| **6** | `models/settings.model.js` & `services/settings.service.js` | Chuyển các khóa cá nhân (`weekly_goal_minutes`, `ui_theme`, `ui_language`, nhắc học) sang bảng `user_settings`; ghi `system_configs.updated_by = req.admin.id`. |
| **7** | `models/aiUsageLog.model.js` & `services/ai.service.js` | Truyền và lưu `user_id` vào `ai_usage_logs` để thống kê chi phí token theo từng học viên. |
| **8** | `routes/api/*.route.js` (subjects, documents, flashcards, quizzes, study-tools, dashboard, statistics, settings, support) | Bật lại `authenticate` middleware và lọc dữ liệu theo `req.user.id`. |
| **9** | `views/admin/layouts/admin.pug` | Bỏ trạng thái `is-disabled` + pill `Sắp có` ở 2 mục **Học viên** (`/admin/users`) và **Tài khoản Admin** (`/admin/admins`), bỏ banner `DEV NO-AUTH`. |
| **10** | `.env` & `README.md` | Xóa `ADMIN_DEV_MODE=true` khỏi `.env` khi đã có đăng nhập thật. |

> **Ghi chú phân cấp Admin:** Giai đoạn đầu chỉ dùng **1 cấp Admin duy nhất** trên bảng `admins`. Nếu về sau cần phân cấp (`SUPER_ADMIN`, `MODERATOR`), chỉ cần thêm cột `role` vào bảng `admins` và bổ sung middleware kiểm tra vai trò sau `admin-auth.middleware.js`.
