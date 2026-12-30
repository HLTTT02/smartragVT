# Báo cáo Kiểm thử Chạy Thực Tế & Audit Hệ Thống (SmartRAG)

**Ngày kiểm thử:** 2026-12-28  
**Skills áp dụng:** `using-superpowers` → `ponytail-audit` + `verification-before-completion`  
**Môi trường chạy thực tế:** Khởi chạy server Express thật (`node index.js` kết nối PostgreSQL thật trên port `3480`, `ADMIN_DEV_MODE=false`) + chạy toàn bộ bộ test tự động (`npm test`).

**Hệ thống làm gì:** SmartRAG (Lumio) là nền tảng web học tập cá nhân hóa (Node.js/Express + Pug SSR + PostgreSQL/pgvector) hỗ trợ quản lý môn học, tải và lập chỉ mục tài liệu PDF/ghi chú, hỏi đáp RAG bằng AI (Gemini/OpenAI), ôn tập Flashcard theo SM-2, tạo Quiz AI và trang quản trị Admin.  
**Mức tải giả định khi đánh giá:** Ứng dụng web đa người dùng (hàng chục đến hàng trăm học viên đăng nhập song song qua trình duyệt + 1–5 quản trị viên).

---

## 1. Kết quả Chạy Thực Tế Tổng Quan

| Hạng mục kiểm thử thực tế | Kết quả | Chi tiết đo được |
|---|---|---|
| Bộ test tự động (`npm test`) | **PASS (22/22)** | 9 file test, 0 fail, exit code `0`, `7.19s` |
| 16 trang SSR Client (`/`, `/dashboard`, `/subjects`, `/documents*`, `/statistics`, `/settings`, `/profile`, `/support`, `/login`, `/register`, `/forgot-password`) | **PASS (16/16)** | Tất cả trả `200 OK` (`text/html`), không crash template |
| 9 trang SSR Admin (`/admin`, `/admin/documents`, `/admin/ai-logs`, `/admin/analytics`, `/admin/tickets`, `/admin/configs`, `/admin/audit-logs`, `/admin/admins`, `/admin/users`) | **PASS (9/9)** | Chưa đăng nhập trả `302 /admin/login`; đăng nhập `admin0001` trả `200 OK` toàn bộ |
| Trang lỗi SSR `404` (`/this-page-does-not-exist-999`) | **PASS** | Trả `404` HTML render từ `views/client/error.pug` |
| Chặn JWT của tài khoản bị khóa (`LOCKED`) | **PASS** | Gọi `GET /api/documents` bằng JWT cũ trả `403 Forbidden` |
| Validation đầu vào Quiz (`POST /api/quizzes/generate`, `/:id/submit`) | **PASS** | Payload sai bị chặn `400 Bad Request` |
| **Kiểm thử IDOR chéo người dùng (User B truy cập dữ liệu User A)** | **FAIL (7/8 lỗ hổng)** | User B đọc/sửa/xóa được tài liệu và flashcard của User A (`200 OK`) |
| **Kiểm thử xác thực trên 14 nhóm API khi chưa đăng nhập** | **FAIL (7 nhóm hở)** | `/api/subjects`, `/api/chapters`, `/api/annotations`, `/api/study-tools`, `/api/dashboard`, `/api/statistics`, `/api/settings` vẫn không bắt buộc `authenticate` |
| **Kiểm thử tham số `:id` không phải số (`/api/*/abc`)** | **FAIL (4/4 trả `500`)** | Văng lỗi PostgreSQL `invalid input syntax for type integer` (`500`) thay vì `400` |

---

## 2. Các vấn đề còn tồn đọng (đã xếp hạng để duyệt sửa)

### MUST FIX — Lỗi nghiêm trọng, lỗ hổng bảo mật & mất dữ liệu

#### 1. Lỗ hổng IDOR nghiêm trọng trên Documents, Flashcards và Quizzes (User B đọc/sửa/xóa dữ liệu của User A)
- **Định vị:** `controllers/api/document.controller.js:19-167`, `services/document.service.js`, `controllers/api/flashcard.controller.js`, `services/flashcard.service.js:139-176`, `controllers/api/quiz.controller.js:51-96`
- **Bằng chứng chạy thực tế:** Đã tạo User A và User B độc lập. User B (đã đăng nhập) gọi API vào ID thuộc User A và đều thành công `200 OK`:
  - `GET /api/documents/:docA` → **`200`** (đọc trộm nội dung tài liệu của User A)
  - `PATCH /api/documents/:docA` → **`200`** (ghi đè tiêu đề tài liệu của User A thành `"Hacked by B"`)
  - `DELETE /api/documents/:docA` → **`200`** (xóa tài liệu của User A)
  - `GET /api/documents/subject/:subA` & `GET /api/flashcards/subject/:subA` → **`200`** (liệt kê toàn bộ tài liệu & flashcard trong môn học riêng của User A)
  - `PATCH /api/flashcards/:cardA` & `DELETE /api/flashcards/:cardA` → **`200`** (sửa và xóa flashcard của User A)
  - Tương tự trên `QuizController`: `getForTake`, `submit`, `remove` chưa kiểm tra `quiz.user_id === req.user.id`.
- **Cách sửa gọn nhất:** Truyền `req.user` (hoặc `req.user.id`) vào các hàm đọc/sửa/xóa/liệt kê theo subject/document và kiểm tra quyền sở hữu (`Number(record.user_id) !== Number(userId)` → ném `NotFoundError(404)`), giống đúng pattern đã chạy tốt ở `SubjectService.getOwnedSubject`.
- **Nếu bỏ qua:** Bất kỳ người dùng nào đăng nhập đều có thể dò ID tuần tự (`1, 2, 3...`) để đọc trộm, sửa hoặc xóa toàn bộ tài liệu, flashcard và bài kiểm tra của người dùng khác.

#### 2. Còn 7 nhóm API chưa bật `authenticate` (cho phép gọi ẩn danh & đốt tiền API AI)
- **Định vị:**
  - `routes/api/subject.route.js:10` (`GET /api/subjects` trả `200` khi chưa đăng nhập; `POST /api/subjects` cho phép tạo ẩn danh)
  - `routes/api/chapter.route.js:8`
  - `routes/api/annotation.route.js:8-11`
  - `routes/api/studyTool.route.js:11-24` (**nguy hiểm:** `POST /api/study-tools/summary/:id/generate` và `mindmap/:id/generate` gọi thẳng Gemini/OpenAI trả phí không cần đăng nhập)
  - `routes/api/dashboard.route.js:6-7` (`GET /api/dashboard/overview` trả `200`)
  - `routes/api/statistics.route.js:8-9` (`GET /api/statistics/overview` trả `200`)
  - `routes/api/settings.route.js:8-11` (`GET /api/settings` trả `200`, `PATCH /api/settings` & `POST /api/settings/reset` không đòi đăng nhập)
- **Cách sửa gọn nhất:** Gắn `router.use(authenticate)` cho cả 7 router trên (giống `/api/documents`, `/api/flashcards`, `/api/quizzes`, `/api/rag`).
- **Nếu bỏ qua:** Khách chưa đăng nhập có thể xem số liệu tổng hợp, tạo/xóa chương và ghi chú, sửa cài đặt chung và gọi spam các endpoint sinh AI làm cạn quota API.

#### 3. Tham số `:id` không phải số làm văng HTTP `500` lỗi PostgreSQL
- **Định vị:** `middlewares/error.middleware.js:8-17` và các route dùng `:subjectId`, `:documentId`, `:quizId`, `:cardId`
- **Bằng chứng chạy thực tế:**
  - `GET /api/subjects/abc` → **`500`** (`invalid input syntax for type integer: "abc"`)
  - `GET /api/documents/abc` → **`500`** (`invalid input syntax for type integer: "abc"`)
  - `GET /api/quizzes/abc` → **`500`** (`invalid input syntax for type integer: "NaN"`)
  - `PATCH /api/flashcards/abc` → **`500`** (`invalid input syntax for type integer: "NaN"`)
- **Cách sửa gọn nhất:** Trong `middlewares/error.middleware.js`, bắt mã lỗi PostgreSQL `err.code === '22P02'` (invalid text representation) → chuyển thành `new ErrorResponse('Tham số ID không hợp lệ', HTTP_STATUS.BAD_REQUEST)` (`400`) — sửa 1 chỗ bảo vệ toàn bộ API.
- **Nếu bỏ qua:** URL gõ nhầm hoặc bot quét tạo ra hàng loạt lỗi `500` giả và lộ thông báo lỗi SQL ở môi trường dev.

#### 4. Mất đồng bộ giữa trang SSR chưa đăng nhập (Preview Mode `200`) và các API đã bật `authenticate` (`401`)
- **Định vị:** `routes/client/index.js:68-75`, `public/client/js/documents.js`, `public/client/js/document-quiz.js`
- **Vấn đề thực tế:** Khi người dùng chưa đăng nhập mở `/documents`, `/documents/quiz`, `/documents/flashcards`, server SSR vẫn trả `200 OK`, nhưng ngay khi họ thao tác (tải danh sách, tạo quiz, tạo flashcard), các lệnh `fetch('/api/...')` nhận `401 Unauthorized` và frontend chỉ báo lỗi chung thay vì chuyển sang `/login`.
- **Cách sửa gọn nhất:** Chọn 1 trong 2 hướng (tùy mong muốn sản phẩm):
  - *Hướng A (khuyến nghị cho app cá nhân hóa):* Gắn middleware bắt buộc đăng nhập (redirect `302 -> /login`) cho các trang SSR cần tài khoản (`/dashboard`, `/subjects`, `/documents*`, `/statistics`, `/settings`, `/profile`).
  - *Hướng B (nếu vẫn muốn khách xem thử giao diện):* Bổ sung xử lý `if (res.status === 401) window.location.href = '/login';` khi gọi API ở client JS.
- **Nếu bỏ qua:** Người dùng mới vào trang web chưa đăng nhập sẽ thấy các nút chức năng báo lỗi khó hiểu thay vì được mời đăng nhập.

#### 5. Chưa có Rate Limiting cho đăng nhập, gửi email OTP và các endpoint gọi AI
- **Định vị:** `index.js`, `routes/api/auth.route.js`, `routes/api/admin.route.js`, `routes/api/quiz.route.js`, `routes/api/studyTool.route.js`
- **Vấn đề:** Không có giới hạn tần suất request nào. Kẻ tấn công có thể dò mật khẩu không giới hạn tại `/api/auth/login` và `/api/admin/auth/login`, spam gửi hàng nghìn email SMTP qua `/api/auth/forgot-password`, hoặc spam gọi Gemini/OpenAI.
- **Cách sửa gọn nhất:** Thêm rate limiter nhẹ (ví dụ `express-rate-limit` hoặc bộ đếm in-memory tối giản cho 1 process): 10 req/15 phút cho auth/OTP và 20 req/15 phút cho các endpoint AI.
- **Nếu bỏ qua:** Dễ bị khóa tài khoản SMTP (Gmail block), dò mật khẩu Admin/User hoặc cạn sạch hạn mức API AI.

#### 6. Không chặn khởi động khi `NODE_ENV=production` vẫn dùng `JWT_SECRET` mặc định
- **Định vị:** `config/index.js:17` (`secret: process.env.JWT_SECRET || 'smartrag-dev-secret-change-in-prod'`)
- **Vấn đề:** Khác với `ADMIN_DEV_MODE` đã có chốt chặn khởi động trên production, `JWT_SECRET` vẫn âm thầm fallback sang chuỗi cứng công khai trong source code nếu quên đặt biến môi trường khi deploy.
- **Cách sửa gọn nhất:** Thêm 3 dòng kiểm tra khi `config.env === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'smartrag-dev-secret-change-in-prod')` thì `throw new Error(...)` / `process.exit(1)` lúc khởi động.
- **Nếu bỏ qua:** Bất kỳ ai đọc repo đều có thể tự ký JWT giả mạo cả User lẫn Admin trên production.

---

### SHOULD FIX — Lỗi logic UI/API, route chết & thiếu test

#### 7. Giao diện Tạo Quiz cho chọn loại `"multiple"` nhưng Backend validation chặn `400`
- **Định vị:** `public/client/js/document-quiz.js:238` vs `validates/quiz.validate.js:10` & `services/quiz.service.js:161-164`
- **Vấn đề:** UI cho phép chọn `quiz-type = "multiple"` (nhiều đáp án), nhưng `generateQuizSchema` chỉ chấp nhận `valid('single', 'boolean')` và `QuizService.generate()` chưa sinh prompt cho dạng `multiple`. Người dùng chọn "Nhiều đáp án" trên UI sẽ bị lỗi `400 Validation failed`.
- **Cách sửa gọn nhất:** Hoặc bỏ tùy chọn `multiple` trên giao diện nếu chưa hỗ trợ chấm nhiều đáp án, hoặc bổ sung `multiple` vào `generateQuizSchema` + `QuizService` (nhưng chấm điểm nhiều đáp án cần đổi logic `submitAttempt`).

#### 8. Route `GET /api/analytics/admin/overview` bị hỏng phân quyền (không thể truy cập)
- **Định vị:** `routes/api/analytics.route.js:9-11`, `middlewares/role.middleware.js:7`
- **Vấn đề:** Route dùng `authenticate` (từ bảng `users`, không có cột `role`) rồi kiểm tra `authorize(ROLES.ADMIN)` (`req.user.role === 'ADMIN'`). Trong khi đó Admin hiện dùng bảng `admins` và middleware `requireAdminAuth` riêng. Mọi request vào endpoint này đều bị `403`.
- **Cách sửa gọn nhất:** Đổi sang `requireAdminAuth` (hoặc xóa route thừa này nếu Admin đã dùng `/api/admin/analytics`).

#### 9. Cấu hình bảo mật HTTP còn lỏng ở `index.js`
- **Định vị:** `index.js:24-25` (`helmet({ contentSecurityPolicy: false })` và `cors()` mở toàn bộ origin `*`)
- **Vấn đề:** `cors()` không giới hạn `origin` khi triển khai thực tế; `contentSecurityPolicy: false` tắt hoàn toàn lớp chống XSS của Helmet.
- **Cách sửa gọn nhất:** Cấu hình `cors({ origin: process.env.CORS_ORIGIN || true, credentials: true })` và chỉ bật CSP sau khi kiểm tra các script/style inline trong Pug.

#### 10. Các service phức tạp chưa có test tự động
- **Định vị:** `services/document.service.js`, `services/rag.service.js`, `services/ai.service.js`, `services/studyTool.service.js`, `services/chapter.service.js`, `services/annotation.service.js`
- **Vấn đề:** Toàn bộ pipeline xử lý file PDF/DOCX, cắt chunk, lưu vector pgvector, SSE streaming RAG và phân tích JSON từ AI hiện chưa có unit test chống hồi quy.
- **Cách sửa gọn nhất:** Viết thêm 1 file test tập trung vào các nhánh dễ lỗi nhất: `AIService.parseSafeJson`, `QuizService.submitAttempt` tính điểm, và kiểm tra IDOR cho Document/Flashcard/Quiz sau khi sửa Mục #1.

---

## 3. Kết luận

- **Verdict:** Ứng dụng khởi chạy ổn định (`22/22` test tự động PASS, toàn bộ 16 trang Client SSR và 9 trang Admin SSR trả `200 OK`, trang lỗi `404` HTML hoạt động đúng), **nhưng chưa an toàn để chạy đa người dùng thực tế** — cần ưu tiên sửa ngay **Mục #1 (IDOR), Mục #2 (7 API chưa có `authenticate`), Mục #3 (lỗi `500` khi `:id` sai kiểu) và Mục #4 (đồng bộ SSR/FE khi gặp `401`)**.
- **Not checked:** Chưa gọi trực tiếp API ngoài trả phí thật (Gemini/OpenAI embedding & chat stream, Cloudinary upload file thật, gửi email Gmail thực tế tới hộp thư ngoài) và chưa chạy kiểm thử hiệu năng chịu tải (load testing đồng thời nhiều kết nối).
