const assert = require('assert');
const http = require('http');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { pool } = require('../config/database');
const apiRoutes = require('../routes/api');
const clientRoutes = require('../routes/client');
const errorHandler = require('../middlewares/error.middleware');

function req(port, method, urlPath, body = null, cookie = '') {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (cookie) headers.Cookie = cookie;

    const r = http.request({ hostname: '127.0.0.1', port, path: urlPath, method, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text: data, json });
      });
    });
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}

(async () => {
  const app = express();
  app.set('view engine', 'pug');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.use(express.json());
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api', apiRoutes);
  app.use('/', clientRoutes);
  app.use(errorHandler);

  const PORT = 3481;
  const server = await new Promise((resolve) => {
    const s = app.listen(PORT, '127.0.0.1', () => resolve(s));
  });

  const email = `continue_test_${Date.now()}@example.com`;
  let userId = null;

  try {
    // 0. Tạo user tạm + đăng nhập
    const rReg = await req(PORT, 'POST', '/api/auth/register', {
      displayName: 'Continue Study Tester',
      email,
      password: 'Password123!',
      currentSemester: 'HK 1',
    });
    assert.ok([200, 201].includes(rReg.status), `Register failed: ${rReg.text}`);
    userId = rReg.json?.data?.user?.id || rReg.json?.data?.id;

    const rLogin = await req(PORT, 'POST', '/api/auth/login', {
      email,
      password: 'Password123!',
    });
    assert.strictEqual(rLogin.status, 200, `Login failed: ${rLogin.text}`);
    const cookie = (rLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    // Tạo môn học test & bấm "Bắt đầu học"
    const rSub = await req(PORT, 'POST', '/api/subjects', { name: 'Toán rời rạc Test' }, cookie);
    assert.strictEqual(rSub.status, 201, `Create subject failed: ${rSub.text}`);
    const subjectId = rSub.json.data.id;

    const rStart = await req(PORT, 'PATCH', `/api/subjects/${subjectId}/study`, null, cookie);
    assert.strictEqual(rStart.status, 200, 'Start study failed');
    assert.ok(rStart.json.data.last_studied_at, 'last_studied_at must be set');

    // === CASE 1: Môn chưa có tài liệu -> /documents?subjectId=<id>&empty=1 ===
    const c1 = await req(PORT, 'GET', `/api/subjects/${subjectId}/continue`, null, cookie);
    assert.strictEqual(c1.status, 200);
    assert.strictEqual(c1.json.data.caseCode, 'NO_DOCUMENTS');
    assert.strictEqual(c1.json.data.url, `/documents?subjectId=${subjectId}&empty=1`);
    console.log('CASE 1 (NO_DOCUMENTS): PASS ->', c1.json.data.url);

    // Tạo tài liệu #1 (chưa mở bao giờ)
    const d1Res = await pool.query(
      `INSERT INTO documents (user_id, subject_id, title, doc_type, content_text, total_pages, processing_status)
       VALUES ($1, $2, 'Tài liệu 1', 'NOTE', 'Nội dung tài liệu 1', 10, 'INDEXED')
       RETURNING id`,
      [userId, subjectId]
    );
    const doc1Id = d1Res.rows[0].id;

    // === CASE 4: Chưa mở tài liệu nào, môn có đúng 1 tài liệu -> mở tài liệu đó ===
    const c4 = await req(PORT, 'GET', `/api/subjects/${subjectId}/continue`, null, cookie);
    assert.strictEqual(c4.status, 200);
    assert.strictEqual(c4.json.data.caseCode, 'OPEN_SINGLE_DOCUMENT');
    assert.strictEqual(c4.json.data.url, `/documents/${doc1Id}/read?page=1`);
    console.log('CASE 4 (OPEN_SINGLE_DOCUMENT): PASS ->', c4.json.data.url);

    // Tạo tài liệu #2 (vẫn chưa mở tài liệu nào)
    const d2Res = await pool.query(
      `INSERT INTO documents (user_id, subject_id, title, doc_type, content_text, total_pages, processing_status)
       VALUES ($1, $2, 'Tài liệu 2', 'NOTE', 'Nội dung tài liệu 2', 12, 'INDEXED')
       RETURNING id`,
      [userId, subjectId]
    );
    const doc2Id = d2Res.rows[0].id;

    // === CASE 5: Chưa mở tài liệu nào, môn có nhiều tài liệu -> danh sách tài liệu của môn ===
    const c5 = await req(PORT, 'GET', `/api/subjects/${subjectId}/continue`, null, cookie);
    assert.strictEqual(c5.status, 200);
    assert.strictEqual(c5.json.data.caseCode, 'LIST_MULTIPLE_DOCUMENTS');
    assert.strictEqual(c5.json.data.url, `/documents?subjectId=${subjectId}`);
    console.log('CASE 5 (LIST_MULTIPLE_DOCUMENTS): PASS ->', c5.json.data.url);

    // === Lưu last_document_id & last_page khi người dùng đọc tài liệu #1 tại trang 5 ===
    const rOpen = await req(PORT, 'PATCH', `/api/documents/${doc1Id}/open`, { page: 5 }, cookie);
    assert.strictEqual(rOpen.status, 200, `Mark opened failed: ${rOpen.text}`);
    assert.strictEqual(Number(rOpen.json.data.last_read_page), 5);

    // === CASE 2: Có last_document_id và tài liệu còn tồn tại -> mở trang đọc tại last_page ===
    const c2 = await req(PORT, 'GET', `/api/subjects/${subjectId}/continue`, null, cookie);
    assert.strictEqual(c2.status, 200);
    assert.strictEqual(c2.json.data.caseCode, 'RESUME_LAST_DOCUMENT');
    assert.strictEqual(c2.json.data.documentId, doc1Id);
    assert.strictEqual(c2.json.data.page, 5);
    assert.strictEqual(c2.json.data.url, `/documents/${doc1Id}/read?page=5`);
    console.log('CASE 2 (RESUME_LAST_DOCUMENT): PASS ->', c2.json.data.url);

    // === CASE 3: Có last_document_id nhưng tài liệu đã bị xóa -> danh sách tài liệu của môn ===
    // (Xóa tài liệu #1; lúc này môn chỉ còn 1 tài liệu #2, nhưng vẫn phải vào danh sách vì last_document_id đã bị xóa!)
    const rDel = await req(PORT, 'DELETE', `/api/documents/${doc1Id}`, null, cookie);
    assert.strictEqual(rDel.status, 200, `Delete doc1 failed: ${rDel.text}`);

    const c3 = await req(PORT, 'GET', `/api/subjects/${subjectId}/continue`, null, cookie);
    assert.strictEqual(c3.status, 200);
    assert.strictEqual(c3.json.data.caseCode, 'LAST_DOCUMENT_DELETED');
    assert.strictEqual(c3.json.data.url, `/documents?subjectId=${subjectId}`);
    console.log('CASE 3 (LAST_DOCUMENT_DELETED): PASS ->', c3.json.data.url);

    // Kiểm tra thêm SSR các URL đích trả 200 OK
    const rDocsPage = await req(PORT, 'GET', `/documents?subjectId=${subjectId}&empty=1`, null, cookie);
    const rReadPage = await req(PORT, 'GET', `/documents/${doc2Id}/read?page=3`, null, cookie);
    assert.strictEqual(rDocsPage.status, 200);
    assert.strictEqual(rReadPage.status, 200);

    // Kiểm tra SSR /read?page=3 cũng tự lưu last_document_id=doc2Id, last_page=3
    const subAfter = await pool.query('SELECT last_document_id, last_page FROM subjects WHERE id = $1', [subjectId]);
    assert.strictEqual(Number(subAfter.rows[0].last_document_id), doc2Id);
    assert.strictEqual(Number(subAfter.rows[0].last_page), 3);
    console.log('SSR_SAVE_PROGRESS: PASS (last_document_id=%d, last_page=%d)', doc2Id, 3);

    console.log('ALL 5 CASES + READING PROGRESS PERSISTENCE: 100% PASS!');
  } finally {
    if (userId) {
      await pool.query('DELETE FROM users WHERE id = $1', [userId]);
      console.log(`CLEANUP: deleted temp user id=${userId}`);
    }
    server.close();
    await pool.end();
  }
})().catch((err) => {
  console.error('TEST_FAILED:', err);
  process.exit(1);
});
