# SmartRag (Lumio)

Nền tảng hỗ trợ học tập thông minh tích hợp **AI RAG** (hỏi đáp bám sát tài liệu kèm trích dẫn trang), **Trình đọc tài liệu** (bản đọc Markdown/KaTeX + bản PDF gốc + đánh dấu/Text Box), **Flashcard (thuật toán SM-2)** và **Bài kiểm tra trắc nghiệm AI**.

---

## 1. Yêu cầu môi trường cần cài trước

Trước khi chạy dự án, máy cần cài đặt:

- **Node.js** `>= 18.x` (khuyên dùng bản LTS) kèm `npm`: https://nodejs.org
- **PostgreSQL** `>= 15` có cài extension **`pgvector`** (hoặc chạy nhanh bằng Docker image `pgvector/pgvector:pg17`)
- **Git**: https://git-scm.com/downloads
- Tài khoản dịch vụ ngoài (điền vào file `.env`):
  - **Google AI Studio (`GEMINI_API_KEY`)**: dùng cho AI RAG, tạo Flashcard, tạo Bài kiểm tra và Embedding vector.
  - **Cloudinary**: dùng để lưu trữ file PDF/tài liệu tải lên.

---

## 2. Các thư viện cần cài đặt

Toàn bộ thư viện đã được khai báo sẵn trong `package.json`. Bạn chỉ cần chạy **1 lệnh duy nhất**:

```bash
npm install
```

### Danh sách chi tiết các thư viện trong dự án

| Nhóm | Thư viện | Phiên bản | Công dụng |
|---|---|---|---|
| **Web & Giao diện** | `express` | `^4.22.3` | Web framework backend |
| | `pug` | `^3.0.3` | Template engine render giao diện SSR |
| **Cơ sở dữ liệu** | `pg` | `^8.23.1` | Driver kết nối PostgreSQL |
| | `pgvector` | `^0.2.1` | Hỗ trợ kiểu dữ liệu vector 768 chiều cho RAG |
| **AI & RAG** | `@google/genai` | `^3.11.1` | Gọi Gemini (`gemini-3.5-flash-lite`, `gemini-embedding-001`) |
| | `openai` | `^4.71.1` | Tùy chọn nhà cung cấp OpenAI (khi đổi `AI_PROVIDER=openai`) |
| **Đọc tài liệu & Upload** | `pdfjs-dist` | `^6.5.438` | Trích xuất nội dung từng trang PDF & dựng bản đọc |
| | `pdf-parse` | `^1.1.4` | Bóc tách văn bản dự phòng từ file PDF |
| | `mammoth` | `^1.13.1` | Đọc nội dung file Word (`.docx`) |
| | `multer` | `^1.4.5-lts.2` | Nhận file upload từ form |
| | `cloudinary` | `^2.12.0` | Lưu trữ file tài liệu lên đám mây |
| **Bảo mật & Tiện ích** | `dotenv` | `^16.6.1` | Đọc biến môi trường từ file `.env` |
| | `joi` | `^17.13.9` | Kiểm tra hợp lệ dữ liệu đầu vào (validation) |
| | `helmet` | `^8.3.1` | Tăng cường HTTP security headers |
| | `cors` | `^2.8.6` | Cấu hình CORS |
| | `cookie-parser` | `^1.4.7` | Đọc cookie từ request |
| | `morgan` | `^1.12.1` | Ghi log HTTP request |
| | `bcryptjs` | `^2.4.3` | Mã hóa mật khẩu |
| | `jsonwebtoken` | `^9.0.3` | Xác thực JWT |
| **Phát triển (Dev)** | `nodemon` | `^3.1.14` | Tự động khởi động lại server khi sửa code |

*(Nếu cần cài thủ công từng gói, có thể chạy:)*
```bash
npm install express pug pg pgvector @google/genai openai pdfjs-dist pdf-parse mammoth multer cloudinary dotenv joi helmet cors cookie-parser morgan bcryptjs jsonwebtoken
npm install -D nodemon
```

---

## 3. Cấu hình biến môi trường (`.env`)

Tạo file `.env` ở thư mục gốc dự án (tham khảo `.env.example`):

```env
# Server
PORT=3000
NODE_ENV=development

# PostgreSQL + pgvector
DB_HOST=localhost
DB_PORT=5432
DB_NAME=smartrag
DB_USER=postgres
DB_PASSWORD=postgres

# JWT
JWT_SECRET=thay_bang_chuoi_bi_mat_cua_ban
JWT_EXPIRES_IN=7d

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# AI Provider (gemini | openai)
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key
GEMINI_CHAT_MODEL=gemini-3.5-flash-lite
GEMINI_PDF_MODEL=gemini-3.5-flash-lite
GEMINI_EMBED_MODEL=gemini-embedding-001
EMBEDDING_DIM=768

# Upload limit (MB)
MAX_FILE_SIZE_MB=20
```

> **Lưu ý:** Không bao giờ đẩy file `.env` lên GitHub (đã được chặn sẵn trong `.gitignore`).

---

## 4. Khởi tạo PostgreSQL & Chạy dự án

1. **Khởi chạy PostgreSQL có `pgvector`** (ví dụ bằng Docker):
   ```bash
   docker run -d --name smartrag-pg -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=smartrag -p 5432:5432 pgvector/pgvector:pg17
   ```
   Sau đó bật extension `vector` trong database `smartrag`:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```
2. **Cài thư viện:**
   ```bash
   npm install
   ```
3. **Chạy server:**
   - Chế độ phát triển (tự reload khi sửa code):
     ```bash
     npm run dev
     ```
   - Chế độ thường:
     ```bash
     npm start
     ```
4. Mở trình duyệt tại: `http://localhost:3000`

---

## 5. Cấu trúc thư mục chính

```text
smartRag/
├── config/          # Cấu hình DB, Cloudinary, biến môi trường
├── controllers/     # Xử lý request (client SSR & API)
├── core/            # Chuẩn hóa response & constants
├── helpers/         # Bóc tách PDF, chunking, thuật toán SM-2, JWT...
├── middlewares/     # Upload, validate, xử lý lỗi
├── models/          # Truy vấn PostgreSQL (tách riêng từng bảng)
├── public/          # CSS thuần & JavaScript frontend
├── routes/          # Định tuyến client & API
├── services/        # Logic nghiệp vụ (AI, RAG, Quiz, Flashcard...)
├── validates/       # Schema Joi kiểm tra dữ liệu
├── views/           # Giao diện Pug (layouts, partials, pages)
└── index.js         # Điểm khởi chạy ứng dụng Express
```


---

## Khu vực Quản trị (Admin Dev Mode — Chỉ dùng nội bộ)

> **CẢNH BÁO BẢO MẬT:** Chế độ `ADMIN_DEV_MODE=true` **CHỈ dùng để kiểm thử nội bộ trên máy cá nhân (localhost)** khi chưa bật đăng nhập (Nhóm A). **TUYỆT ĐỐI KHÔNG deploy lên môi trường production.**
> - Server sẽ **tự động từ chối khởi động** (`exit 1`) nếu `NODE_ENV=production` mà `ADMIN_DEV_MODE=true`.
> - Mọi request tới `/admin/*` và `/api/admin/*` không xuất phát từ `localhost` (`127.0.0.1` / `::1`) hoặc khi `ADMIN_DEV_MODE` khác `true` đều bị chặn với `HTTP 403 Forbidden`.
> - Khi bật đăng nhập (Nhóm A), xem danh sách việc cần làm tại `docs/GROUP_A_TODO.md`.
