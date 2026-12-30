# Báo cáo Khắc Phục & Xác Minh Kiểm Thử (Superpowers + TDD)

**Ngày hoàn thành:** 2026-12-28  
**Quy trình áp dụng:** `using-superpowers` → `test-driven-development` (RED → GREEN) → `verification-before-completion`  
**Lệnh xác minh cuối:** `npm test` (`node --test tests/*.test.js`) — **Exit code `0`**

---

## 1. Kết quả Trước & Sau khi sửa

| Hạng mục | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Lệnh `npm test` | Không có script `"test"` | `npm test` chạy toàn bộ 9 file test |
| Test hiện có (`7` file) | 8 PASS / 3 FAIL | **11 PASS / 0 FAIL** |
| Test TDD mới (`tdd-audit-red` + `auth-and-error`) | 0 PASS / 11 FAIL (RED) | **11 PASS / 0 FAIL (GREEN)** |
| **Tổng toàn bộ suite** | **8 PASS / 14 FAIL** | **22 PASS / 0 FAIL (7.58s)** |

---

## 2. Chi tiết các vấn đề đã khắc phục

| # | Mức độ | Vấn đề | Thay đổi đã thực hiện | File liên quan | Xác minh |
|---|---|---|---|---|---|
| 1 | Critical | `QuizService.generate()` đánh mất `userId` → quiz tạo bởi AI lưu `user_id = NULL` | Nhận `userId = null` trong `generate()` và truyền xuống `createWithQuestions({ userId, ... })`; bổ sung tương thích `selectedOption` trong `submitAttempt()` | `services/quiz.service.js` | `RED #1` **PASS** |
| 2 | Critical | User bị khóa (`LOCKED`/`SUSPENDED`) vẫn vượt qua `authenticate` & `optionalAuth` | `authenticate` ném `ForbiddenError (403)` nếu `user.status !== 'ACTIVE'`; `optionalAuth` bỏ qua không gắn `req.user` nếu không `ACTIVE` | `middlewares/auth.middleware.js` | `RED #2`, `RED #3` **PASS** |
| 3 | High | `requireAdminAuth` crash `TypeError` khi thiếu `req.originalUrl` | Phòng thủ `String(req.originalUrl || '').startsWith('/api/')` | `middlewares/admin-auth.middleware.js` | `RED #4` **PASS** |
| 4 | High | `routes/api/quiz.route.js` thiếu validation & `validates/quiz.validate.js` lệch schema | Đồng bộ `generateQuizSchema` & `submitQuizSchema` theo `QuizService`, gắn `validate(...)` cho `POST /generate` và `POST /:quizId/submit` | `validates/quiz.validate.js`, `routes/api/quiz.route.js` | `RED #5`, `RED #6` **PASS** |
| 5 | High | `GET /admin` bị `express.static` trả `301` thay vì `302` (`tests/admin-auth.test.js` FAIL) | Thêm `{ redirect: false }` vào `express.static(path.join(__dirname, 'public'), { redirect: false })` và cố định `ADMIN_DEV_MODE: 'false'` trong `tests/admin-auth.test.js` | `index.js`, `tests/admin-auth.test.js` | `tests/admin-auth.test.js` **PASS** |
| 6 | High | `tests/admin.test.js` lệch hợp đồng `async requireAdminAuth` (`403` cũ vs `401`/redirect mới) | Chuyển `runUnitTests()` sang `async`, cập nhật assertion đúng hành vi `401` (API) / `302 /admin/login` (SSR) và kiểm tra `actor` thực tế trên audit log | `tests/admin.test.js` | `tests/admin.test.js` **PASS** |
| 7 | High | `tests/user-auth.test.js` FAIL vì đòi `devOtp` trong response | Giữ nguyên bảo mật không lộ `devOtp` ở production; test xác minh bản ghi OTP trong bảng `password_reset_otps`, đặt hash mã test và chạy đủ luồng `verify-otp` → `reset-password` → đăng nhập mới → chặn dùng lại OTP | `tests/user-auth.test.js` | `tests/user-auth.test.js` **PASS** |
| 8 | Medium | Thiếu script `"test"` trong `package.json` | Thêm `"test": "node --test tests/*.test.js"` | `package.json` | `npm test` **PASS (exit 0)** |
| 9 | Critical | Chưa bật `authenticate` bắt buộc trên `/api/documents`, `/api/flashcards`, `/api/quizzes` | Gắn `router.use(authenticate)` cho cả 3 router và cập nhật `tests/flashcard.api.test.js` kiểm tra 401 khi chưa đăng nhập + đăng nhập JWT | `routes/api/document.route.js`, `routes/api/flashcard.route.js`, `routes/api/quiz.route.js`, `tests/flashcard.api.test.js` | `tests/auth-and-error.test.js` (`#1`–`#3`), `tests/flashcard.api.test.js` **PASS** |
| 10 | Critical | *(Phát hiện thêm khi bật auth)* `FlashcardService.reviewCard()` không lưu `userId` vào `flashcard_reviews` & `study_sessions` → `reviewedToday = 0` | Truyền `userId: req.user?.id` từ `FlashcardController.review` xuống `FlashcardService.reviewCard` → `FlashcardReviewModel.create` & `StudySessionModel.create` | `controllers/api/flashcard.controller.js`, `services/flashcard.service.js` | `tests/flashcard.api.test.js` **PASS** |
| 11 | Medium | `middlewares/error.middleware.js` trả raw JSON cho trang SSR & thiếu `views/client/error.pug` | Tạo `views/client/error.pug` theo giao diện Lumio và bật redirect `401 -> /login` + `res.render('client/error')` cho non-API routes | `views/client/error.pug`, `middlewares/error.middleware.js` | `tests/auth-and-error.test.js` (`#4`, `#5`) **PASS** |

---

## 3. Hạng mục mở rộng tiếp theo (tùy chọn)

- Bổ sung thêm unit/integration test cho `DocumentService`, `RagService`, `AIService`, `StudyToolService` và cân nhắc bật `authenticate` cho `POST /api/support/tickets` nếu không cần nhận ticket ẩn danh.
