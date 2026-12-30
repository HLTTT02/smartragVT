# Báo cáo Khắc Phục Toàn Bộ Must Fix & Xác Minh Chạy Thực Tế (SmartRAG)

**Ngày hoàn thành:** 2026-12-28  
**Báo cáo đầu vào:** `docs/live-audit-report.md` (6 mục **Must Fix `#1`–`#6`**)  
**Quy trình thực hiện:** `using-superpowers` → `test-driven-development` (8 test **RED** → sửa code tối giản theo `ponytail full` → **GREEN**) → `verification-before-completion` (`npm test` + chạy server thật `live-audit.js` + kiểm tra process production guard).

---

## 1. Bảng So Sánh Trước & Sau Khi Sửa (Bằng Chứng Chạy Thực Tế)

| Hạng mục kiểm thử thực tế | Trước khi sửa | Sau khi sửa | Trạng thái |
|---|---|---|---|
| Bộ test tự động (`npm test`) | 22 PASS / 0 FAIL *(chưa có 8 test Must Fix)* | **30 PASS / 0 FAIL** (`6.08s`, exit `0`) | **PASS** |
| Kiểm thử IDOR chéo user (User B truy cập tài nguyên User A) | **FAIL** (7/8 endpoint trả `200 OK`) | **8/8 bị chặn `404`** (Subject, Document, Flashcard, Quiz) | **PASS** |
| Xác thực 14 nhóm API khi chưa đăng nhập | **FAIL** (7 nhóm chưa có `authenticate`) | **14/14 trả `401 Unauthorized`** | **PASS** |
| Tham số `:id` không phải số (`/api/*/abc`) | **FAIL** (4/4 văng `500` lỗi PostgreSQL) | **4/4 trả `400`** (`"Tham số ID không hợp lệ"`) | **PASS** |
| Đồng bộ SSR Client khi API trả `401` | Báo lỗi chung, không chuyển hướng | Tự động redirect về `/login` qua interceptor `window.fetch` trong `default.pug` | **PASS** |
| Rate Limiting (Auth, OTP, Admin Login, AI) | Không có giới hạn | Trả `429 Too Many Requests` + header `Retry-After` khi vượt ngưỡng | **PASS** |
| Chốt chặn `JWT_SECRET` mặc định ở `NODE_ENV=production` | Khởi động bình thường với secret công khai | In `[FATAL]` và thoát tiến trình ngay lập tức (`EXIT_CODE=1`) | **PASS** |
| 16 trang SSR Client & 9 trang SSR Admin | 25/25 `200 OK` | **25/25 `200 OK`** (không hồi quy) | **PASS** |

---

## 2. Chi Tiết Từng Mục Must Fix Đã Khắc Phục

### Must Fix `#1` — Đóng toàn bộ lỗ hổng IDOR trên Documents, Flashcards và Quizzes
- **Thay đổi:**
  - `services/document.service.js` & `controllers/api/document.controller.js`: thêm `assertOwner(doc, userId)` kiểm tra `Number(doc.user_id) !== Number(userId)` → ném `NotFoundError (404)`; truyền `req.user` / `req.user.id` vào `listBySubject`, `getById`, `markOpened`, `fetchOriginalFileBuffer`, `reprocess`, `getChatHistory`, `clearChatHistory`, `askStream`, `summarize`, `update`, `remove`, và toàn bộ thao tác `notes`/`highlights`/`texts` theo `documentId`.
  - `models/flashcard.model.js` & `models/quiz.model.js`: bổ sung `f.user_id` và `q.user_id` vào `BASE_SELECT` *(phát hiện quan trọng trong bước chạy live E2E vì trước đó `findById` không SELECT cột `user_id` nên kiểm tra quyền ở service bị bỏ qua trên DB thật)*.
  - `services/flashcard.service.js` & `controllers/api/flashcard.controller.js`: kiểm tra quyền sở hữu `user_id` trong `updateCard`, `deleteCard`, `reviewCard`, `listByDocument`, `listBySubject`; bổ sung truyền `userId` cho `generateForDocument` và `generateForSubject`.
  - `services/quiz.service.js` & `controllers/api/quiz.controller.js`: kiểm tra quyền sở hữu `user_id` trong `getByIdWithQuestions`, `submitAttempt`, `deleteQuiz`.
- **Xác minh:** Unit test `MUST FIX #1a`, `#1b`, `#1c` PASS + chạy server thật User B gọi 8/8 endpoint của User A đều nhận `404`.

### Must Fix `#2` — Bật bắt buộc `authenticate` trên 7 nhóm API còn lại
- **Thay đổi:** Gắn `router.use(authenticate)` trên:
  - `routes/api/subject.route.js`
  - `routes/api/chapter.route.js`
  - `routes/api/annotation.route.js`
  - `routes/api/studyTool.route.js`
  - `routes/api/dashboard.route.js`
  - `routes/api/statistics.route.js`
  - `routes/api/settings.route.js`
- **Xác minh:** Unit test `MUST FIX #2` PASS + chạy server thật 14/14 endpoint không token đều trả `401`.

### Must Fix `#3` — Xử lý lỗi PostgreSQL `22P02` (tham số `:id` không phải số) thành HTTP `400`
- **Thay đổi:** `middlewares/error.middleware.js` — bổ sung nhánh `else if (err.code === '22P02')` trả `400 Bad Request` (`"Tham số ID không hợp lệ"`).
- **Xác minh:** Unit test `MUST FIX #3` PASS + chạy server thật `GET /api/subjects/abc`, `GET /api/documents/abc`, `GET /api/quizzes/abc`, `PATCH /api/flashcards/abc` đều trả `400` (0 lỗi `500`).

### Must Fix `#4` — Đồng bộ UX giữa SSR Client và API trả `401`
- **Thay đổi:** `views/client/layouts/default.pug` — thêm `window.fetch` interceptor gọn nhẹ: khi bất kỳ yêu cầu `/api/*` (trừ `/api/auth/*`) trả về `401`, trình duyệt tự động chuyển hướng sang `/login`, trong khi vẫn giữ nguyên hiển thị trang SSR `200 OK` không phá vỡ luồng Preview Mode.
- **Xác minh:** Unit test `MUST FIX #4` PASS + toàn bộ 16 trang SSR Client render `200 OK`.

### Must Fix `#5` — Bổ sung Rate Limiting cho Auth, OTP và các endpoint AI
- **Thay đổi:**
  - Tạo `middlewares/rateLimit.middleware.js` (zero-dependency in-memory fixed-window limiter, có comment `shortcut:` ghi rõ giới hạn single-process và hướng nâng cấp Redis khi scale ngang), cấu hình 3 mức:
    - `authRateLimiter`: 30 req / 15 phút (`POST /api/auth/login`, `/register`, `/api/admin/auth/login`)
    - `otpRateLimiter`: 10 req / 15 phút (`POST /api/auth/forgot-password`, `/verify-otp`, `/reset-password`)
    - `aiRateLimiter`: 30 req / 15 phút (`POST /api/quizzes/generate`, `/api/flashcards/*/generate`, `/api/study-tools/*/generate`, `/api/documents/:id/ask`, `/summarize`, `/api/rag/subject/:id/ask`)
- **Xác minh:** Unit test `MUST FIX #5` PASS (request thứ `max + 1` bị chặn với `429` và header `Retry-After`).

### Must Fix `#6` — Chốt chặn khởi động Production nếu `JWT_SECRET` thiếu hoặc dùng giá trị mặc định
- **Thay đổi:** `config/index.js` & `index.js` — thêm `assertSafeJwtSecret()` và gọi ngay lúc khởi động cạnh `assertSafeAdminDevMode()`.
- **Xác minh:**
  - Unit test `MUST FIX #6` PASS.
  - Chạy thực tế process: `NODE_ENV=production ADMIN_DEV_MODE=false JWT_SECRET=smartrag-dev-secret-change-in-prod node index.js` → in `[FATAL] JWT_SECRET chưa được cấu hình an toàn cho NODE_ENV=production...` và thoát ngay với `EXIT_CODE=1`.

---

## 3. File Test Mới Bổ Sung

- `tests/must-fix-security.test.js` — 8 unit test kiểm thử hồi quy cho toàn bộ 6 mục Must Fix (`#1a`, `#1b`, `#1c`, `#2`, `#3`, `#4`, `#5`, `#6`), tất cả đều chạy qua chu trình TDD **8/8 RED → 8/8 GREEN**.

---

## 4. Hạng Mục Còn Lại (Should Fix `#7`–`#10` trong `docs/live-audit-report.md` — chưa sửa theo phạm vi duyệt)

1. **`#7`** Đồng bộ tùy chọn Quiz `multiple` giữa UI (`public/client/js/document-quiz.js`) và backend (`validates/quiz.validate.js` / `services/quiz.service.js`).
2. **`#8`** Sửa hoặc gỡ route hỏng phân quyền `GET /api/analytics/admin/overview` (`routes/api/analytics.route.js`).
3. **`#9`** Siết cấu hình `cors()` và `helmet` CSP trong `index.js`.
4. **`#10`** Bổ sung unit test cho `DocumentService`, `RagService`, `AIService`, `StudyToolService`.
