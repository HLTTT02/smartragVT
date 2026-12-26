-- ============================================================================
-- FILE KHỞI TẠO CƠ SỞ DỮ LIỆU HOÀN CHỈNH: smartrag (23 BẢNG) - BẢN ĐÃ CHỈNH SỬA
-- Hệ quản trị: PostgreSQL >= 15 (cần cho cú pháp ON DELETE SET NULL (cột))
--              + Extension pgvector (>= 0.8 khuyên dùng)
-- ============================================================================
-- [CHỈ DÙNG KHI DEV] Muốn xóa sạch schema cũ rồi chạy lại toàn bộ file này
-- (MẤT HẾT DỮ LIỆU TEST), bỏ comment 2 dòng dưới đây:
-- DROP SCHEMA public CASCADE;
-- CREATE SCHEMA public;
-- Lý do: các câu CREATE TABLE IF NOT EXISTS sẽ BỎ QUA bảng đã tồn tại, nên bảng
-- tạo từ phiên bản cũ (thiếu user_id, total_pages...) sẽ không được cập nhật.
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS vector;

-- Hàm Trigger dùng chung: tự động cập nhật cột updated_at mỗi khi bản ghi bị sửa
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- NHÓM A: XÁC THỰC, TÀI KHOẢN & CÀI ĐẶT (4 BẢNG)
-- ============================================================================

-- [BẢNG 1] users
-- Tác dụng: Lưu thông tin đăng nhập, hồ sơ học viên (tên, học kỳ, avatar) và trạng thái khóa/xóa mềm.
CREATE TABLE IF NOT EXISTS users (
    id               SERIAL PRIMARY KEY,
    email            VARCHAR(255) NOT NULL,
    password_hash    TEXT NOT NULL,
    display_name     VARCHAR(150) NOT NULL CHECK (length(btrim(display_name)) > 0),
    account_type     VARCHAR(100) NOT NULL DEFAULT 'Tài khoản cá nhân',
    phone            VARCHAR(20),
    avatar_url       TEXT,
    status           VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                     CHECK (status IN ('ACTIVE', 'LOCKED')),
    current_semester VARCHAR(100),   -- NULL cho đến khi học viên tự chọn học kỳ
    last_login_at    TIMESTAMPTZ,
    deleted_at       TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE users IS 'Lưu tài khoản đăng nhập, hồ sơ học viên, học kỳ và trạng thái xóa mềm.';
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email
    ON users (lower(email)) WHERE deleted_at IS NULL;

-- [BẢNG 2] user_settings
-- Tác dụng: Lưu tùy chọn cá nhân của học viên (mục tiêu giờ học/tuần, ngôn ngữ, giao diện sáng/tối, bật/tắt thông báo).
-- Dòng này được TỰ ĐỘNG tạo khi có user mới (xem trigger trg_users_create_settings ở cuối file).
CREATE TABLE IF NOT EXISTS user_settings (
    user_id                    INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    weekly_goal_minutes        INT NOT NULL DEFAULT 480 CHECK (weekly_goal_minutes > 0),
    language                   VARCHAR(10) NOT NULL DEFAULT 'vi' CHECK (language IN ('vi', 'en')),
    theme                      VARCHAR(10) NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
    daily_reminder_enabled     BOOLEAN NOT NULL DEFAULT TRUE,
    daily_reminder_time        TIME NOT NULL DEFAULT '19:00:00',
    flashcard_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    weekly_email_report        BOOLEAN NOT NULL DEFAULT FALSE
);
COMMENT ON TABLE user_settings IS 'Lưu cài đặt mục tiêu tuần, ngôn ngữ, giao diện và cấu hình nhắc học của học viên.';

-- [BẢNG 3] password_reset_otps
-- Tác dụng: Lưu mã OTP đã băm (hash), thời hạn và số lần nhập sai khi học viên dùng chức năng Quên mật khẩu.
-- LƯU Ý: PostgreSQL không có TTL tự xóa. Khi kiểm tra OTP luôn lọc
--        "expires_at > now() AND used_at IS NULL" và định kỳ dọn các dòng hết hạn (xem cuối file).
CREATE TABLE IF NOT EXISTS password_reset_otps (
    id         SERIAL PRIMARY KEY,
    user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    otp_hash   TEXT NOT NULL,
    attempts   SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_reset_otps_expiry CHECK (expires_at > created_at)
);
COMMENT ON TABLE password_reset_otps IS 'Lưu mã OTP đặt lại mật khẩu (đã băm), hạn sử dụng và số lần thử sai của User.';

-- [BẢNG 4] admins
-- Tác dụng: Lưu tài khoản quản trị viên tách biệt hoàn toàn với User, có cờ bắt buộc đổi mật khẩu ở lần đầu.
-- Tài khoản admin đầu tiên nên được tạo bằng file seed Node (băm mật khẩu bằng bcrypt/argon2),
-- KHÔNG đặt mật khẩu thật trong file SQL.
CREATE TABLE IF NOT EXISTS admins (
    id                   SERIAL PRIMARY KEY,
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
COMMENT ON TABLE admins IS 'Lưu tài khoản quản trị viên độc lập để đăng nhập vào cổng Admin riêng.';
CREATE UNIQUE INDEX IF NOT EXISTS uq_admins_email
    ON admins (lower(email)) WHERE deleted_at IS NULL;

-- ============================================================================
-- NHÓM B: KHÔNG GIAN MÔN HỌC, TÀI LIỆU & TRÌNH ĐỌC (5 BẢNG)
-- ============================================================================

-- [BẢNG 5] subjects
-- Tác dụng: Lưu danh sách môn học (Workspace) của từng học viên, icon, màu chủ đề và trạng thái đang học/hoàn thành.
-- Lưu ý Node: nếu giá trị truyền vào là NULL thì DB KHÔNG dùng DEFAULT mà báo lỗi NOT NULL;
--             hãy dùng COALESCE($icon, '</>') và COALESCE($color, '#5B47E0') khi INSERT.
CREATE TABLE IF NOT EXISTS subjects (
    id              SERIAL PRIMARY KEY,
    user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL CHECK (length(btrim(name)) > 0),
    icon            VARCHAR(20) NOT NULL DEFAULT '</>' CHECK (length(btrim(icon)) > 0),
    color_theme     VARCHAR(30) NOT NULL DEFAULT '#5B47E0'
                    CHECK (color_theme ~ '^#[0-9A-Fa-f]{6}$'),
    status          VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS'
                    CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
    last_studied_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_subjects_user_name UNIQUE (user_id, name),
    CONSTRAINT uq_subjects_id_user UNIQUE (id, user_id)
);
COMMENT ON TABLE subjects IS 'Quản lý danh sách môn học (Workspace) của từng học viên.';

-- [BẢNG 6] chapters
-- Tác dụng: Lưu các chương/bài học trong mỗi môn để theo dõi thứ tự học và tính % hoàn thành môn học.
CREATE TABLE IF NOT EXISTS chapters (
    id           SERIAL PRIMARY KEY,
    subject_id   INT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    order_index  INT NOT NULL DEFAULT 1 CHECK (order_index > 0),
    title        VARCHAR(255) NOT NULL,
    summary_note TEXT,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_chapters_subject_order UNIQUE (subject_id, order_index),
    CONSTRAINT uq_chapters_id_subject UNIQUE (id, subject_id)   -- để các bảng khác ràng buộc "chương thuộc đúng môn"
);
COMMENT ON TABLE chapters IS 'Lưu danh sách chương thuộc từng môn học và trạng thái hoàn thành để tính tiến độ.';

-- [BẢNG 7] documents
-- Tác dụng: Lưu thông tin file PDF, ghi chú hoặc bài tập đã tải lên, trạng thái xử lý AI, bản tóm tắt và trang đang đọc dở.
-- File PDF thật nằm ở thư mục uploads/ (hoặc dịch vụ lưu trữ ngoài); cột file_url chỉ lưu đường dẫn.
CREATE TABLE IF NOT EXISTS documents (
    id                   SERIAL PRIMARY KEY,
    user_id              INT NOT NULL,
    subject_id           INT NOT NULL,
    chapter_id           INT,
    title                VARCHAR(255) NOT NULL,
    doc_type             VARCHAR(20) NOT NULL DEFAULT 'PDF'
                         CHECK (doc_type IN ('PDF', 'NOTE', 'EXERCISE')),
    file_url             TEXT,
    file_size_bytes      BIGINT NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
    content_text         TEXT,
    preview_excerpt      TEXT,
    preview_page         INT DEFAULT 1 CHECK (preview_page > 0),
    total_pages          INT CHECK (total_pages > 0),
    last_read_page       INT NOT NULL DEFAULT 1 CHECK (last_read_page > 0),
    summary_text         TEXT,
    summary_generated_at TIMESTAMPTZ,
    processing_status    VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                         CHECK (processing_status IN ('PENDING', 'PROCESSING', 'INDEXED', 'FAILED')),
    error_message        TEXT,
    last_opened_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_documents_subject_user
        FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id) ON DELETE CASCADE,
    -- Chương phải thuộc ĐÚNG môn của tài liệu; xóa chương chỉ đặt chapter_id về NULL
    CONSTRAINT fk_documents_chapter_subject
        FOREIGN KEY (chapter_id, subject_id) REFERENCES chapters(id, subject_id)
        ON DELETE SET NULL (chapter_id),
    CONSTRAINT uq_documents_id_subject UNIQUE (id, subject_id),
    CONSTRAINT uq_documents_id_user UNIQUE (id, user_id),
    CONSTRAINT chk_documents_last_read_page
        CHECK (total_pages IS NULL OR last_read_page <= total_pages)
);
COMMENT ON TABLE documents IS 'Lưu tài liệu PDF/ghi chú/bài tập, dung lượng, trạng thái bóc tách RAG, bản tóm tắt và vị trí trang đang đọc.';

-- [BẢNG 8] document_annotations
-- Tác dụng: Lưu các thao tác tương tác trong trình đọc tài liệu (bôi vàng Highlight, gắn Note, chèn Text) kèm vị trí JSONB.
-- Gợi ý position_data: {"mode":"text","start":120,"end":168} khi đọc bản văn bản,
--                      {"mode":"pdf","x":10,"y":20,"w":30,"h":4} (tọa độ %) khi đọc bản PDF gốc.
CREATE TABLE IF NOT EXISTS document_annotations (
    id              SERIAL PRIMARY KEY,
    document_id     INT NOT NULL,
    user_id         INT NOT NULL,
    annotation_type VARCHAR(20) NOT NULL
                    CHECK (annotation_type IN ('HIGHLIGHT', 'NOTE', 'TEXT')),
    page_number     INT NOT NULL CHECK (page_number > 0),
    selected_text   TEXT,
    note_content    TEXT,
    color           VARCHAR(20) NOT NULL DEFAULT '#FEF08A'
                    CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    position_data   JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_annotations_document_user
        FOREIGN KEY (document_id, user_id) REFERENCES documents(id, user_id) ON DELETE CASCADE,
    CONSTRAINT chk_annotation_has_content CHECK (
        (annotation_type = 'HIGHLIGHT'
            AND (length(btrim(COALESCE(selected_text, ''))) > 0 OR position_data <> '{}'::jsonb))
     OR (annotation_type IN ('NOTE', 'TEXT')
            AND length(btrim(COALESCE(note_content, ''))) > 0)
    )
);
COMMENT ON TABLE document_annotations IS 'Lưu highlight, ghi chú (note) và chữ chèn (text) của học viên bên trong trình đọc tài liệu.';

-- [BẢNG 9] document_bookmarks
-- Tác dụng: Lưu các trang quan trọng mà học viên đánh dấu (ghim lại) trong tài liệu để mở nhanh.
CREATE TABLE IF NOT EXISTS document_bookmarks (
    id          SERIAL PRIMARY KEY,
    document_id INT NOT NULL,
    user_id     INT NOT NULL,
    page_number INT NOT NULL CHECK (page_number > 0),
    label       VARCHAR(150),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_bookmarks_document_user
        FOREIGN KEY (document_id, user_id) REFERENCES documents(id, user_id) ON DELETE CASCADE,
    CONSTRAINT uq_bookmarks_doc_user_page UNIQUE (document_id, user_id, page_number)
);
COMMENT ON TABLE document_bookmarks IS 'Lưu các trang được học viên đánh dấu (bookmark) trong từng tài liệu.';

-- ============================================================================
-- NHÓM C: LÕI AI & RAG (3 BẢNG)
-- ============================================================================

-- [BẢNG 10] document_chunks
-- Tác dụng: Lưu từng đoạn văn bản nhỏ đã cắt ra từ tài liệu cùng vector embedding (pgvector) để tìm kiếm ngữ nghĩa RAG.
-- LƯU Ý 1: chunk_index đếm TỪ 1 (CHECK > 0). Nếu code Node đánh số từ 0 thì insert sẽ bị từ chối.
-- LƯU Ý 2: gemini-embedding-001 mặc định trả 3072 chiều. Khi gọi API phải truyền
--          config: { outputDimensionality: 768 } để khớp vector(768).
-- LƯU Ý 3: document_chunks không có user_id; mọi truy vấn RAG PHẢI kiểm tra môn học
--          (subject_id) thuộc user hiện tại trước khi tìm kiếm.
-- LƯU Ý 4: khi lọc "WHERE subject_id = ..." cùng HNSW, trong transaction truy vấn nên chạy:
--          SET LOCAL hnsw.iterative_scan = relaxed_order;   (pgvector >= 0.8)
CREATE TABLE IF NOT EXISTS document_chunks (
    id              SERIAL PRIMARY KEY,
    document_id     INT NOT NULL,
    subject_id      INT NOT NULL,
    chapter_title   VARCHAR(255),
    page_number     INT DEFAULT 1 CHECK (page_number > 0),
    chunk_index     INT NOT NULL CHECK (chunk_index > 0),
    content         TEXT NOT NULL,
    embedding_model VARCHAR(100),
    embedding       vector(768),
    CONSTRAINT fk_chunks_document_subject
        FOREIGN KEY (document_id, subject_id) REFERENCES documents(id, subject_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT uq_chunks_doc_index UNIQUE (document_id, chunk_index)
);
COMMENT ON TABLE document_chunks IS 'Lưu các phân đoạn văn bản và vector embedding (768 chiều) phục vụ truy xuất RAG.';

-- [BẢNG 11] chat_sessions
-- Tác dụng: Lưu từng phiên trò chuyện hỏi đáp AI gắn với một môn học hoặc một tài liệu cụ thể.
CREATE TABLE IF NOT EXISTS chat_sessions (
    id          SERIAL PRIMARY KEY,
    user_id     INT NOT NULL,
    subject_id  INT NOT NULL,
    document_id INT,
    title       VARCHAR(255) NOT NULL DEFAULT 'Phiên hỏi đáp mới',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_chat_sessions_subject_user
        FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id) ON DELETE CASCADE,
    -- Tài liệu phải thuộc ĐÚNG môn của phiên chat; xóa tài liệu chỉ đặt document_id về NULL
    CONSTRAINT fk_chat_sessions_document_subject
        FOREIGN KEY (document_id, subject_id) REFERENCES documents(id, subject_id)
        ON DELETE SET NULL (document_id)
);
COMMENT ON TABLE chat_sessions IS 'Quản lý các cuộc hội thoại hỏi đáp AI theo môn học hoặc theo tài liệu.';

-- [BẢNG 12] chat_messages
-- Tác dụng: Lưu lịch sử tin nhắn giữa học viên và AI kèm danh sách trích dẫn nguồn số trang PDF (citations JSONB).
-- Gợi ý citations: [{"document_id":1,"page":3,"snippet":"..."}] (không phụ thuộc id của chunk,
-- để trích dẫn cũ vẫn dùng được khi tài liệu được index lại).
CREATE TABLE IF NOT EXISTS chat_messages (
    id         SERIAL PRIMARY KEY,
    session_id INT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role       VARCHAR(20) NOT NULL CHECK (role IN ('USER', 'ASSISTANT')),
    content    TEXT NOT NULL,
    citations  JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE chat_messages IS 'Lưu nội dung tin nhắn hỏi đáp RAG và mảng trích dẫn số trang tài liệu.';

-- ============================================================================
-- NHÓM D: ÔN TẬP CHỦ ĐỘNG & THỐNG KÊ HỌC TẬP (7 BẢNG)
-- ============================================================================

-- [BẢNG 13] flashcards
-- Tác dụng: Lưu thẻ ghi nhớ (mặt trước/sau) kèm tham số thuật toán lặp lại ngắt quãng SM-2 để tính lịch ôn tập.
CREATE TABLE IF NOT EXISTS flashcards (
    id               SERIAL PRIMARY KEY,
    user_id          INT NOT NULL,
    subject_id       INT NOT NULL,
    document_id      INT,
    chapter_id       INT,
    front            TEXT NOT NULL,
    back             TEXT NOT NULL,
    source_page      INT,
    ease_factor      REAL NOT NULL DEFAULT 2.5 CHECK (ease_factor >= 1.3),
    interval_days    INT NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
    repetitions      INT NOT NULL DEFAULT 0 CHECK (repetitions >= 0),
    last_reviewed_at TIMESTAMPTZ,
    next_review_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_flashcards_subject_user
        FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id) ON DELETE CASCADE,
    CONSTRAINT fk_flashcards_document_subject
        FOREIGN KEY (document_id, subject_id) REFERENCES documents(id, subject_id)
        ON DELETE SET NULL (document_id),
    CONSTRAINT fk_flashcards_chapter_subject
        FOREIGN KEY (chapter_id, subject_id) REFERENCES chapters(id, subject_id)
        ON DELETE SET NULL (chapter_id),
    CONSTRAINT uq_flashcards_id_user UNIQUE (id, user_id)
);
COMMENT ON TABLE flashcards IS 'Lưu thẻ ghi nhớ và trạng thái lịch ôn tập theo thuật toán SM-2.';

-- [BẢNG 14] flashcard_reviews
-- Tác dụng: Lưu lịch sử từng lần học viên ôn thẻ (điểm nhớ 0-5) để vẽ biểu đồ số thẻ ôn mỗi ngày và tỷ lệ nhớ.
CREATE TABLE IF NOT EXISTS flashcard_reviews (
    id           SERIAL PRIMARY KEY,
    flashcard_id INT NOT NULL,
    user_id      INT NOT NULL,
    rating       SMALLINT NOT NULL CHECK (rating BETWEEN 0 AND 5),
    reviewed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_reviews_flashcard_user
        FOREIGN KEY (flashcard_id, user_id) REFERENCES flashcards(id, user_id) ON DELETE CASCADE
);
COMMENT ON TABLE flashcard_reviews IS 'Ghi lại lịch sử từng lần ôn Flashcard để thống kê tần suất ôn và độ ghi nhớ.';

-- [BẢNG 15] quizzes
-- Tác dụng: Lưu thông tin các bộ đề kiểm tra trắc nghiệm được AI sinh ra theo môn, chương hoặc tài liệu.
CREATE TABLE IF NOT EXISTS quizzes (
    id          SERIAL PRIMARY KEY,
    user_id     INT NOT NULL,
    subject_id  INT NOT NULL,
    chapter_id  INT,
    document_id INT,
    title       VARCHAR(255) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_quizzes_subject_user
        FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id) ON DELETE CASCADE,
    CONSTRAINT fk_quizzes_chapter_subject
        FOREIGN KEY (chapter_id, subject_id) REFERENCES chapters(id, subject_id)
        ON DELETE SET NULL (chapter_id),
    CONSTRAINT fk_quizzes_document_subject
        FOREIGN KEY (document_id, subject_id) REFERENCES documents(id, subject_id)
        ON DELETE SET NULL (document_id),
    CONSTRAINT uq_quizzes_id_user UNIQUE (id, user_id)
);
COMMENT ON TABLE quizzes IS 'Lưu danh sách các bài kiểm tra (Quiz) của học viên.';

-- [BẢNG 16] quiz_questions
-- Tác dụng: Lưu từng câu hỏi trắc nghiệm, các lựa chọn, đáp án đúng, lời giải thích, trang nguồn và chương liên quan.
-- options ví dụ: {"A":"...","B":"...","C":"...","D":"..."}; correct_option phải là một khóa trong options.
-- Lưu ý: chapter_id ở đây chỉ kiểm tra chương tồn tại; việc chương thuộc cùng môn với quiz
--        nên được kiểm tra ở code Node khi sinh câu hỏi.
CREATE TABLE IF NOT EXISTS quiz_questions (
    id             SERIAL PRIMARY KEY,
    quiz_id        INT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    chapter_id     INT REFERENCES chapters(id) ON DELETE SET NULL,
    order_index    INT NOT NULL CHECK (order_index > 0),
    question_text  TEXT NOT NULL,
    options        JSONB NOT NULL,
    correct_option VARCHAR(10) NOT NULL,
    explanation    TEXT,
    source_page    INT,
    CONSTRAINT uq_quiz_questions_order UNIQUE (quiz_id, order_index),
    CONSTRAINT chk_correct_in_options CHECK (options ? correct_option)
);
COMMENT ON TABLE quiz_questions IS 'Lưu chi tiết câu hỏi, đáp án, giải thích và chapter_id để phát hiện chương kiến thức yếu.';

-- [BẢNG 17] quiz_attempts
-- Tác dụng: Lưu kết quả tổng quan của mỗi lượt nộp bài kiểm tra (tổng câu, số câu đúng, điểm %) cho màn Thống kê.
CREATE TABLE IF NOT EXISTS quiz_attempts (
    id              SERIAL PRIMARY KEY,
    quiz_id         INT NOT NULL,
    user_id         INT NOT NULL,
    total_questions INT NOT NULL CHECK (total_questions > 0),
    correct_answers INT NOT NULL CHECK (correct_answers >= 0 AND correct_answers <= total_questions),
    score_percent   NUMERIC(5,2) NOT NULL CHECK (score_percent >= 0 AND score_percent <= 100),
    completed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_attempts_quiz_user
        FOREIGN KEY (quiz_id, user_id) REFERENCES quizzes(id, user_id) ON DELETE CASCADE
);
COMMENT ON TABLE quiz_attempts IS 'Lưu kết quả tổng điểm mỗi lượt làm bài kiểm tra của học viên.';

-- [BẢNG 18] quiz_attempt_answers
-- Tác dụng: Lưu đáp án học viên đã chọn cho từng câu hỏi trong 1 lượt làm bài để làm màn Xem lại câu sai và tìm chương yếu.
CREATE TABLE IF NOT EXISTS quiz_attempt_answers (
    id            SERIAL PRIMARY KEY,
    attempt_id    INT NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
    question_id   INT NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
    chosen_option VARCHAR(10),
    is_correct    BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_attempt_question UNIQUE (attempt_id, question_id)
);
COMMENT ON TABLE quiz_attempt_answers IS 'Lưu chi tiết từng câu trả lời của học viên trong lượt làm bài Quiz.';

-- [BẢNG 19] study_sessions
-- Tác dụng: Ghi nhận thời lượng học tính bằng giây theo từng môn & hoạt động để vẽ biểu đồ tuần, mục tiêu tuần và streak.
-- Khi thống kê theo ngày/tuần hãy quy đổi múi giờ: started_at AT TIME ZONE 'Asia/Ho_Chi_Minh'.
CREATE TABLE IF NOT EXISTS study_sessions (
    id               SERIAL PRIMARY KEY,
    user_id          INT NOT NULL,
    subject_id       INT NOT NULL,
    activity_type    VARCHAR(20) NOT NULL
                     CHECK (activity_type IN ('READ_DOC', 'FLASHCARD', 'QUIZ', 'AI_CHAT')),
    duration_seconds INT NOT NULL CHECK (duration_seconds > 0),
    started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at         TIMESTAMPTZ,
    CONSTRAINT fk_study_sessions_subject_user
        FOREIGN KEY (subject_id, user_id) REFERENCES subjects(id, user_id) ON DELETE CASCADE,
    CONSTRAINT chk_study_sessions_end CHECK (ended_at IS NULL OR ended_at >= started_at)
);
COMMENT ON TABLE study_sessions IS 'Lưu nhật ký thời gian học (theo giây) để tính biểu đồ tuần, mục tiêu giờ học và chuỗi ngày học.';

-- ============================================================================
-- NHÓM E: QUẢN TRỊ & GIÁM SÁT HỆ THỐNG DÀNH CHO ADMIN (4 BẢNG)
-- ============================================================================

-- [BẢNG 20] ai_usage_logs
-- Tác dụng: Ghi log mỗi lần gọi Gemini API (loại tác vụ, số token, độ trễ ms, lỗi) để Admin theo dõi chi phí và hiệu năng RAG.
CREATE TABLE IF NOT EXISTS ai_usage_logs (
    id            SERIAL PRIMARY KEY,
    user_id       INT REFERENCES users(id) ON DELETE SET NULL,
    action_type   VARCHAR(30) NOT NULL
                  CHECK (action_type IN ('CHAT', 'EMBEDDING', 'SUMMARY', 'GENERATE_QUIZ', 'GENERATE_FLASHCARD')),
    model_name    VARCHAR(100) NOT NULL,
    input_tokens  INT NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
    output_tokens INT NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
    latency_ms    INT NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
    status        VARCHAR(20) NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'ERROR')),
    error_message TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE ai_usage_logs IS 'Giám sát lượng token tiêu thụ, độ trễ phản hồi và lỗi API AI cho Admin.';

-- [BẢNG 21] support_tickets
-- Tác dụng: Lưu yêu cầu trợ giúp/báo lỗi từ học viên (mục Trợ giúp & hỗ trợ) và nội dung phản hồi xử lý của Admin.
CREATE TABLE IF NOT EXISTS support_tickets (
    id          SERIAL PRIMARY KEY,
    user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category    VARCHAR(30) NOT NULL DEFAULT 'OTHER'
                CHECK (category IN ('BUG', 'AI_QUALITY', 'ACCOUNT', 'OTHER')),
    subject     VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'OPEN'
                CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
    admin_reply TEXT,
    handled_by  INT REFERENCES admins(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
);
COMMENT ON TABLE support_tickets IS 'Quản lý phiếu hỗ trợ, báo lỗi từ học viên và phản hồi của Admin.';

-- [BẢNG 22] system_configs
-- Tác dụng: Lưu các tham số cấu hình động của hệ thống & RAG (giới hạn file, chunk_size, top_k, model AI) để Admin chỉnh trên web.
CREATE TABLE IF NOT EXISTS system_configs (
    key         VARCHAR(100) PRIMARY KEY,
    value       TEXT NOT NULL,
    description TEXT,
    updated_by  INT REFERENCES admins(id) ON DELETE SET NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE system_configs IS 'Lưu các tham số cấu hình hệ thống và pipeline RAG dạng key-value cho Admin chỉnh sửa.';

-- [BẢNG 23] admin_audit_logs
-- Tác dụng: Ghi nhật ký vết mọi thao tác quan trọng của Admin (khóa user, sửa cấu hình, xử lý ticket) để kiểm tra bảo mật.
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id          SERIAL PRIMARY KEY,
    admin_id    INT REFERENCES admins(id) ON DELETE SET NULL,
    action      VARCHAR(100) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id   VARCHAR(100),
    detail      JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE admin_audit_logs IS 'Lưu nhật ký các hành động quản trị của Admin để truy vết và đảm bảo an toàn.';

-- ============================================================================
-- TRIGGER TỰ ĐỘNG
-- ============================================================================

-- 1. Tự động cập nhật updated_at
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_admins_updated_at ON admins;
CREATE TRIGGER trg_admins_updated_at
    BEFORE UPDATE ON admins FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_chapters_updated_at ON chapters;
CREATE TRIGGER trg_chapters_updated_at
    BEFORE UPDATE ON chapters FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_document_annotations_updated_at ON document_annotations;
CREATE TRIGGER trg_document_annotations_updated_at
    BEFORE UPDATE ON document_annotations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_system_configs_updated_at ON system_configs;
CREATE TRIGGER trg_system_configs_updated_at
    BEFORE UPDATE ON system_configs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Tự động tạo dòng user_settings (giá trị mặc định) ngay khi có user mới đăng ký
CREATE OR REPLACE FUNCTION create_user_settings()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO user_settings (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_create_settings ON users;
CREATE TRIGGER trg_users_create_settings
    AFTER INSERT ON users FOR EACH ROW EXECUTE FUNCTION create_user_settings();

-- ============================================================================
-- TẠO CHỈ MỤC (INDEX) TỐI ƯU KHÓA NGOẠI & TÌM KIẾM RAG
-- ============================================================================
-- Nhóm A
CREATE INDEX IF NOT EXISTS idx_reset_otps_user
    ON password_reset_otps(user_id, created_at DESC) WHERE used_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_reset_otps_expires ON password_reset_otps(expires_at);

-- Nhóm B
CREATE INDEX IF NOT EXISTS idx_documents_user_subject ON documents(user_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_documents_chapter ON documents(chapter_id);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(processing_status);
CREATE INDEX IF NOT EXISTS idx_annotations_doc_user_page
    ON document_annotations(document_id, user_id, page_number);

-- Nhóm C
CREATE INDEX IF NOT EXISTS idx_chunks_subject ON document_chunks(subject_id);
CREATE INDEX IF NOT EXISTS idx_chunks_embedding
    ON document_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_chunks_content_fts
    ON document_chunks USING gin (to_tsvector('simple', content));
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_subject ON chat_sessions(user_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_document ON chat_sessions(document_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_time ON chat_messages(session_id, created_at);

-- Nhóm D
CREATE INDEX IF NOT EXISTS idx_flashcards_subject ON flashcards(subject_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_document ON flashcards(document_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_chapter ON flashcards(chapter_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_user_review ON flashcards(user_id, next_review_at);
CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_card_time ON flashcard_reviews(flashcard_id, reviewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_user_time ON flashcard_reviews(user_id, reviewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_quizzes_subject ON quizzes(subject_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_user ON quizzes(user_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_chapter ON quizzes(chapter_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_document ON quizzes(document_id);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_chapter ON quiz_questions(chapter_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_time ON quiz_attempts(user_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz ON quiz_attempts(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempt_answers_question ON quiz_attempt_answers(question_id);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_time ON study_sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_sessions_subject ON study_sessions(subject_id);

-- Nhóm E
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_time ON ai_usage_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_action_time ON ai_usage_logs(action_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_time ON ai_usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status_time ON support_tickets(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_handled_by ON support_tickets(handled_by);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_time ON admin_audit_logs(admin_id, created_at DESC);

-- ============================================================================
-- NẠP CẤU HÌNH HỆ THỐNG MẶC ĐỊNH
-- ============================================================================
INSERT INTO system_configs (key, value, description) VALUES
    ('max_file_size_mb', '20', 'Dung lượng tối đa của mỗi file PDF tải lên (MB)'),
    ('max_docs_per_user', '50', 'Số lượng tài liệu tối đa mỗi người dùng được lưu'),
    ('rag_chunk_size', '800', 'Số ký tự mục tiêu cho mỗi phân đoạn văn bản (Chunk)'),
    ('rag_chunk_overlap', '100', 'Số ký tự gối đầu giữa hai phân đoạn liên tiếp'),
    ('rag_top_k', '5', 'Số đoạn văn bản liên quan nhất lấy ra cho mỗi câu hỏi RAG'),
    ('rag_embedding_model', 'gemini-embedding-001', 'Mô hình tạo Vector Embedding hiện tại'),
    ('rag_embedding_dimensions', '768', 'Số chiều vector khớp với cột document_chunks.embedding'),
    ('default_llm_model', 'gemini-2.5-flash', 'Mô hình ngôn ngữ mặc định cho hỏi đáp và sinh học liệu')
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- GHI CHÚ VẬN HÀNH (KHÔNG TỰ CHẠY - chỉ để tham khảo)
-- ============================================================================
-- 1. Dọn OTP hết hạn / đã dùng (gọi định kỳ từ Node bằng setInterval hoặc dùng pg_cron):
--      DELETE FROM password_reset_otps
--      WHERE expires_at < now() - interval '1 day' OR used_at IS NOT NULL;
-- 2. Tạo tài khoản admin đầu tiên bằng file seed Node (băm mật khẩu bằng bcrypt/argon2),
--    đặt must_change_password = TRUE để buộc đổi mật khẩu ở lần đăng nhập đầu.
-- 3. Xóa mềm user (deleted_at) chỉ ẩn tài khoản; dữ liệu học tập vẫn còn. Cần một tác vụ
--    xóa hẳn (DELETE FROM users ...) sau một thời gian nếu muốn dọn dữ liệu.