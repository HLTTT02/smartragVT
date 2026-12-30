# Báo cáo Kiểm thử theo TDD & Các Vấn Đề Tồn Đọng (SmartRAG)

**Ngày kiểm thử:** 2026-12-28  
**Phương pháp:** Test-Driven Development (TDD — chạy toàn bộ test suite hiện có + viết test **RED** tái hiện lỗi thực tế trên production code, chưa sửa code nguồn).  
**File test RED mới tạo:** `tests/tdd-audit-red.test.js`

---

## 1. Tổng quan kết quả kiểm thử

| Bộ test | Lệnh chạy | Tổng | PASS | FAIL | Ghi chú |
|---|---|---:|---:|---:|---|
| Suite hiện có (7 file) | `node --test tests/*.test.js` *(trước khi thêm RED)* | 11 | 8 | 3 | Fail ở `admin-auth.test.js`, `admin.test.js`, `user-auth.test.js` |
| Suite TDD RED mới | `node --test tests/tdd-audit-red.test.js` | 6 | 0 | 6 | **6/6 FAIL đúng kỳ vọng** (xác nhận lỗi tồn tại trong code thật) |

### Chi tiết các test hiện có đã PASS (8/11)
- `tests/srs.test.js` — 5/5 PASS (SM-2 rating, ease factor floor `1.3`, interval progression, leech flag, streak theo múi giờ `Asia/Ho_Chi_Minh`).
- `tests/flashcard.api.test.js` — 1/1 PASS (CRUD, filter, queue, 4-button review, progress).
- `tests/group-a-models.test.js` — 1/1 PASS (4 model `users`, `user_settings`, `password_reset_otps`, `admins`).
- `tests/user-isolation.test.js` — 1/1 PASS (cô lập dữ liệu cơ bản giữa User A & User B).

---

## 2. Danh sách các vấn đề tồn đọng (xếp theo mức độ nghiêm trọng)

### CRITICAL — Bảo mật & Toàn vẹn dữ liệu

#### 1. `QuizService.generate()` đánh mất `userId` khi tạo Quiz bằng AI
- **Vị trí:** `services/quiz.service.js:105-195` (được gọi từ `controllers/api/quiz.controller.js:25-35`)
- **Bằng chứng RED:** `RED #1` (`tests/tdd-audit-red.test.js:15`) — `Expected 42, received undefined`.
- **Nguyên nhân:** `QuizController.generate` đã truyền `userId: req.user?.id || null` vào `QuizService.generate(...)`, nhưng hàm `generate()` không nhận `userId` trong tham số destructuring và không truyền `userId` xuống `this.createWithQuestions(...)`.
- **Tác động:** Mọi bài quiz do AI tạo ra đều bị lưu `user_id = NULL` trong DB. Khi người dùng đã đăng nhập gọi `GET /api/quizzes` (lọc `WHERE q.user_id = $1`), bài quiz họ vừa tạo sẽ **biến mất khỏi danh sách của chính họ**.

#### 2. Tài khoản bị khóa (`LOCKED` / `SUSPENDED`) vẫn vượt qua `authenticate` và `optionalAuth`
- **Vị trí:** `middlewares/auth.middleware.js:30-50`
- **Bằng chứng RED:**
  - `RED #2` (`tests/tdd-audit-red.test.js:58`): `authenticate` cho phép user `status: 'LOCKED'` đi tiếp thay vì trả `403`.
  - `RED #3` (`tests/tdd-audit-red.test.js:86`): `optionalAuth` vẫn gắn `req.user` cho user `status: 'SUSPENDED'`.
- **Nguyên nhân:** `routes/client/index.js:31` có kiểm tra `loggedUser.status === 'ACTIVE'`, nhưng `middlewares/auth.middleware.js` hoàn toàn thiếu kiểm tra `user.status !== 'ACTIVE'`.
- **Tác động:** Khi Admin khóa tài khoản học viên, JWT cookie/Bearer cũ của học viên đó vẫn gọi được toàn bộ API cho tới khi token hết hạn.

#### 3. Các nhóm API tài nguyên lõi chưa bật bắt buộc xác thực (`authenticate`)
- **Vị trí:**
  - `routes/api/document.route.js:11-12` (`// router.use(authenticate);` đang bị comment)
  - `routes/api/flashcard.route.js:13` (chưa gắn `authenticate`)
  - `routes/api/quiz.route.js:1-13` (chưa gắn `authenticate`)
  - `routes/api/index.js:24, 42` (chỉ gắn `optionalAuth` toàn cục; `POST /api/support/tickets` chưa gắn `authenticate`)
- **Tác động:** Khách chưa đăng nhập vẫn có thể gọi trực tiếp các endpoint tạo/xem/sửa/xóa tài liệu, flashcard, quiz hoặc gửi ticket hỗ trợ.

---

### HIGH — Test hiện có đang FAIL & Lệch hợp đồng Validation

#### 4. `requireAdminAuth` crash `TypeError` khi thiếu `req.originalUrl` & `tests/admin.test.js` đang FAIL
- **Vị trí:** `middlewares/admin-auth.middleware.js:57`, `tests/admin.test.js:26-31`
- **Bằng chứng:**
  - `tests/admin.test.js` FAIL: `TypeError: Cannot read properties of undefined (reading 'startsWith')` tại `admin-auth.middleware.js:57` và `AssertionError: undefined !== 403`.
  - `RED #4` (`tests/tdd-audit-red.test.js:106`): xác nhận `requireAdminAuth` bị reject với `TypeError` thay vì xử lý an toàn (`String(req.originalUrl || '')`).
- **Nguyên nhân:**
  1. `admin-auth.middleware.js:57` gọi `req.originalUrl.startsWith('/api/')` không phòng thủ null/undefined.
  2. `tests/admin.test.js` được viết cho phiên bản `adminAuthStub` đồng bộ cũ trả `403`, trong khi `requireAdminAuth` hiện tại là `async` và trả `401` (API) hoặc redirect `/admin/login` (SSR).

#### 5. `routes/api/quiz.route.js` không gắn validation & `validates/quiz.validate.js` bị lệch schema
- **Vị trí:** `routes/api/quiz.route.js:8-10`, `validates/quiz.validate.js:3-18`
- **Bằng chứng RED:**
  - `RED #5` (`tests/tdd-audit-red.test.js:127`): `submitQuizSchema` từ chối payload hợp lệ `{ answers: [{ questionId: 12, selectedOption: 'B' }], durationSeconds: 45 }` vì schema đang đòi `questionId` dạng `uuid` và `selectedIndex` dạng số, không cho phép `selectedOption` và `durationSeconds`.
  - `RED #6` (`tests/tdd-audit-red.test.js:136`): `POST /api/quizzes/generate` chỉ có 1 handler (không có `validate(...)` middleware).
- **Tác động:** Request rác gửi vào `POST /api/quizzes/generate` và `POST /api/quizzes/:quizId/submit` không bị chặn ở tầng middleware; file `validates/quiz.validate.js` hiện là code chết không tương thích với `QuizService`.

#### 6. `tests/admin-auth.test.js` đang FAIL (`301 !== 302`)
- **Vị trí:** `tests/admin-auth.test.js:39-41`
- **Bằng chứng:** `GET /admin` (chưa đăng nhập, `redirect: 'manual'`) trả về HTTP **`301`** thay vì **`302`** như test kỳ vọng (có thể do `express.static` hoặc route trailing-slash/redirect trước khi vào `requireAdminAuth`).
- **Tác động:** Luồng kiểm thử xác thực Admin bị gãy ngay ở bước 2, các bước kiểm tra đăng nhập/đổi trạng thái admin phía sau chưa được chạy.

#### 7. `tests/user-auth.test.js` đang FAIL ở luồng Quên mật khẩu (`Expected 6-digit devOtp`)
- **Vị trí:** `tests/user-auth.test.js:103-111`, `services/auth.service.js:119-136`
- **Bằng chứng:** `AssertionError: Expected 6-digit devOtp`.
- **Nguyên nhân:** `AuthService.requestPasswordReset` đã chuyển sang gửi OTP thật qua SMTP (`MailService.sendPasswordResetOtp`) và chỉ trả `{ email, expiresAt }` (không trả `devOtp`), nhưng test E2E vẫn đọc `forgotJson.data.devOtp`.
- **Tác động:** Toàn bộ phần kiểm thử `verify-otp`, `reset-password`, đăng nhập mật khẩu mới và chặn dùng lại OTP trong `tests/user-auth.test.js` không chạy được.

---

### MEDIUM — Hạ tầng kiểm thử, Xử lý lỗi & Độ phủ test

#### 8. `middlewares/error.middleware.js` trả raw JSON cho cả trang SSR web
- **Vị trí:** `middlewares/error.middleware.js:23-38`
- **Nguyên nhân:** Phần xử lý redirect `401 -> /login` và `res.render('client/error', ...)` đang bị comment, nên mọi lỗi trên giao diện web SSR đều trả về chuỗi JSON thô cho trình duyệt.

#### 9. Thiếu script `"test"` trong `package.json` và độ phủ test còn thấp
- **Vị trí:** `package.json:9-13`
- **Hiện trạng:** Không có script `"test"` (`npm test` báo lỗi). Các service/luồng nghiệp vụ quan trọng sau hiện **chưa có unit/integration test**:
  - `services/quiz.service.js` (`generate`, `createWithQuestions`, `submitAttempt`, `getOverview`)
  - `services/document.service.js` (`uploadAndIndex`, `reprocess`, `streamDocumentQA`, `summarizeDocument`)
  - `services/rag.service.js`, `services/ai.service.js`, `services/studyTool.service.js`
  - `services/subject.service.js`, `services/chapter.service.js`, `services/annotation.service.js`

---

## 3. Lộ trình khắc phục đề xuất (theo chu trình TDD RED → GREEN → REFACTOR)

1. **Bước 1 (GREEN cho `RED #1`–`#6`):**
   - Truyền `userId` trong `QuizService.generate()` → `createWithQuestions()`.
   - Bổ sung kiểm tra `user.status !== 'ACTIVE'` trong `authenticate` (trả `403`) và `optionalAuth` (bỏ qua không gắn `req.user`).
   - Phòng thủ `String(req.originalUrl || '')` trong `requireAdminAuth`.
   - Đồng bộ `validates/quiz.validate.js` theo `QuizService` và gắn `validate(...)` vào `routes/api/quiz.route.js`.
   - Chạy lại `node --test tests/tdd-audit-red.test.js` xác nhận **6/6 GREEN**.
2. **Bước 2 (Khôi phục 3 test hiện có đang FAIL):**
   - Kiểm tra nguyên nhân `301` tại `/admin` (`tests/admin-auth.test.js`).
   - Cập nhật `tests/admin.test.js` theo hợp đồng `async requireAdminAuth` mới.
   - Tách mock/transport test hoặc đọc OTP test an toàn cho `tests/user-auth.test.js` (không làm lộ `devOtp` ở production).
3. **Bước 3 (Củng cố bảo mật & CI):**
   - Thêm `"test": "node --test tests/*.test.js"` vào `package.json`.
   - Bật `authenticate` cho các API lõi khi đã sẵn sàng chuyển khỏi Preview Mode.
   - Bổ sung unit test cho `QuizService.submitAttempt`, `DocumentService`, và `errorHandler` SSR.
