const config = require('../config');
const DocumentModel = require('../models/document.model');
const ChunkModel = require('../models/chunk.model');
const StudyToolModel = require('../models/studyTool.model');
const AIService = require('./ai.service');
const { BadRequestError, NotFoundError } = require('../core/response/error-response');

const BRANCH_COLORS = ['violet', 'mint', 'amber', 'sky', 'pink', 'orange', 'teal'];

function parseStoredSummary(rawText) {
  if (!rawText) return null;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // Tương thích nếu summary_text trước đây lưu dạng plain text
  }
  return {
    style: 'concise',
    overview: String(rawText),
    keyPoints: [],
    concepts: [],
    reviewQuestions: [],
  };
}

async function getDocumentContext(doc, maxChars = 18000) {
  const chunks = await ChunkModel.sampleByDocument(doc.id, { limit: 16 });
  if (chunks.length) {
    return chunks
      .map((c) => `[Trang ${c.page_number || 1}]\n${c.content}`)
      .join('\n\n')
      .slice(0, maxChars);
  }
  return String(doc.content_text || '').slice(0, maxChars);
}

function getActiveChatModel() {
  return config.ai.provider === 'openai' ? config.ai.openai.chatModel : config.ai.gemini.chatModel;
}

const StudyToolService = {
  async getSummary(documentId) {
    // [NHÓM A]: lọc theo user_id
    const row = await StudyToolModel.getDocumentStudyArtifacts(documentId);
    if (!row) throw new NotFoundError('Không tìm thấy tài liệu');

    return {
      documentId: row.id,
      title: row.title,
      subjectName: row.subject_name,
      chapterTitle: row.chapter_title,
      summary: parseStoredSummary(row.summary_text),
      generatedAt: row.summary_generated_at || null,
    };
  },

  async generateSummary(documentId, { style = 'concise' } = {}) {
    // [NHÓM A]: lọc theo user_id
    const doc = await DocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Không tìm thấy tài liệu');

    const context = await getDocumentContext(doc, 18000);
    if (!context.trim()) {
      throw new BadRequestError('Tài liệu này chưa có nội dung văn bản để tóm tắt');
    }

    const styleInstruction =
      style === 'exam_prep'
        ? 'Tập trung tối đa vào trọng tâm dễ ra thi: công thức, định lý, điều kiện áp dụng, bẫy hay sai và câu hỏi tự kiểm tra.'
        : style === 'detailed'
          ? 'Trình bày chi tiết, rõ mạch logic theo từng phần lớn, giải thích kỹ các khái niệm cốt lõi.'
          : 'Ngắn gọn, súc tích, dễ quét mắt trong 2 phút nhưng không bỏ sót ý quan trọng.';

    const prompt = `Bạn là trợ lý học tập đại học. Hãy tóm tắt tài liệu "${doc.title}" (Môn: ${doc.subject_name || 'Chung'}) bằng tiếng Việt.
Phong cách yêu cầu: ${styleInstruction}
Không dùng ký hiệu Markdown (*, **, #) bên trong chuỗi.
Trả về đúng định dạng JSON:
{
  "overview": "Đoạn tổng quan cốt lõi 2-4 câu",
  "keyPoints": [
    { "title": "Tiêu đề ý chính ngắn", "detail": "Diễn giải ngắn gọn rõ ý", "sourcePage": 1 }
  ],
  "concepts": [
    { "term": "Khái niệm / Định lý / Công thức", "definition": "Giải thích dễ hiểu" }
  ],
  "reviewQuestions": [
    { "question": "Câu hỏi tự kiểm tra nhanh", "hint": "Gợi ý đáp án ngắn" }
  ]
}

NỘI DUNG TÀI LIỆU:
${context}`;

    const started = Date.now();
    try {
      const generated = await AIService.generateJSON(prompt);
      const summaryObj = {
        style,
        overview: String(generated.overview || '').trim(),
        keyPoints: Array.isArray(generated.keyPoints)
          ? generated.keyPoints
              .filter((p) => p && (p.title || p.detail))
              .slice(0, 8)
              .map((p) => ({
                title: String(p.title || '').trim(),
                detail: String(p.detail || '').trim(),
                sourcePage: p.sourcePage ? Math.max(1, Number(p.sourcePage)) : null,
              }))
          : [],
        concepts: Array.isArray(generated.concepts)
          ? generated.concepts
              .filter((c) => c && c.term)
              .slice(0, 8)
              .map((c) => ({
                term: String(c.term || '').trim(),
                definition: String(c.definition || '').trim(),
              }))
          : [],
        reviewQuestions: Array.isArray(generated.reviewQuestions)
          ? generated.reviewQuestions
              .filter((q) => q && q.question)
              .slice(0, 5)
              .map((q) => ({
                question: String(q.question || '').trim(),
                hint: String(q.hint || '').trim(),
              }))
          : [],
      };

      const saved = await StudyToolModel.saveSummary(doc.id, summaryObj);
      await StudyToolModel.logAiUsage({
        actionType: 'SUMMARY',
        modelName: getActiveChatModel(),
        latencyMs: Date.now() - started,
        status: 'SUCCESS',
      });

      return {
        documentId: doc.id,
        title: doc.title,
        summary: summaryObj,
        generatedAt: saved?.summary_generated_at || new Date().toISOString(),
      };
    } catch (err) {
      await StudyToolModel.logAiUsage({
        actionType: 'SUMMARY',
        modelName: getActiveChatModel(),
        latencyMs: Date.now() - started,
        status: 'ERROR',
        errorMessage: err.message,
      });
      throw err;
    }
  },

  async getMindmap(documentId) {
    // [NHÓM A]: lọc theo user_id
    const row = await StudyToolModel.getDocumentStudyArtifacts(documentId);
    if (!row) throw new NotFoundError('Không tìm thấy tài liệu');

    return {
      documentId: row.id,
      title: row.title,
      subjectId: row.subject_id,
      subjectName: row.subject_name,
      chapterTitle: row.chapter_title,
      mindmap: row.mindmap_data || null,
      generatedAt: row.mindmap_generated_at || null,
    };
  },

  async generateMindmap(documentId, { depth = 3, maxBranches = 5 } = {}) {
    // [NHÓM A]: lọc theo user_id
    const doc = await DocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Không tìm thấy tài liệu');

    const context = await getDocumentContext(doc, 18000);
    if (!context.trim()) {
      throw new BadRequestError('Tài liệu này chưa có nội dung văn bản để tạo bản đồ tư duy');
    }

    const prompt = `Hãy xây dựng Bản đồ tư duy (Mind Map) có cấu trúc phân cấp cho tài liệu "${doc.title}" (Môn: ${doc.subject_name || 'Chung'}) bằng tiếng Việt.
Yêu cầu:
- Tạo từ 3 đến ${maxBranches} nhánh chính (branches) bao quát toàn bộ nội dung tài liệu.
- Mỗi nhánh chính có ${depth === 2 ? '2–3 ý con ngắn gọn' : '2–4 ý con kèm giải thích súc tích dễ ôn tập'}.
- Tiêu đề nút thật ngắn (3–8 từ) để hiển thị đẹp trên sơ đồ, phần giải thích đặt ở "summary"/"detail".
- Không dùng ký hiệu Markdown (*, **, #).
- Trả về đúng định dạng JSON:
{
  "rootTitle": "Tên chủ đề trung tâm ngắn gọn",
  "rootSummary": "Mô tả 1 câu về toàn bộ tài liệu",
  "branches": [
    {
      "title": "Tên nhánh chính",
      "summary": "Tóm tắt 1-2 câu về nhánh này",
      "sourcePage": 1,
      "children": [
        {
          "title": "Ý con ngắn gọn",
          "detail": "Giải thích ngắn gọn ý con này để ôn bài",
          "sourcePage": 1
        }
      ]
    }
  ]
}

NỘI DUNG TÀI LIỆU:
${context}`;

    const started = Date.now();
    try {
      const generated = await AIService.generateJSON(prompt);
      const rawBranches = Array.isArray(generated.branches) ? generated.branches : [];
      if (!rawBranches.length) {
        throw new BadRequestError('AI chưa tạo được cấu trúc bản đồ tư duy cho tài liệu này');
      }

      const mindmap = {
        depth,
        rootTitle: String(generated.rootTitle || doc.title).trim(),
        rootSummary: String(generated.rootSummary || '').trim(),
        branches: rawBranches.slice(0, maxBranches).map((b, bIdx) => ({
          id: `b-${bIdx + 1}`,
          title: String(b.title || `Nhánh ${bIdx + 1}`).trim(),
          summary: String(b.summary || '').trim(),
          color: BRANCH_COLORS[bIdx % BRANCH_COLORS.length],
          sourcePage: b.sourcePage ? Math.max(1, Number(b.sourcePage)) : null,
          children: Array.isArray(b.children)
            ? b.children
                .filter((c) => c && c.title)
                .slice(0, 6)
                .map((c, cIdx) => ({
                  id: `b-${bIdx + 1}-c-${cIdx + 1}`,
                  title: String(c.title).trim(),
                  detail: String(c.detail || '').trim(),
                  sourcePage: c.sourcePage ? Math.max(1, Number(c.sourcePage)) : b.sourcePage ? Math.max(1, Number(b.sourcePage)) : null,
                }))
            : [],
        })),
      };

      const saved = await StudyToolModel.saveMindmap(doc.id, mindmap);
      await StudyToolModel.logAiUsage({
        actionType: 'SUMMARY',
        modelName: getActiveChatModel(),
        latencyMs: Date.now() - started,
        status: 'SUCCESS',
      });

      return {
        documentId: doc.id,
        title: doc.title,
        mindmap,
        generatedAt: saved?.mindmap_generated_at || new Date().toISOString(),
      };
    } catch (err) {
      await StudyToolModel.logAiUsage({
        actionType: 'SUMMARY',
        modelName: getActiveChatModel(),
        latencyMs: Date.now() - started,
        status: 'ERROR',
        errorMessage: err.message,
      });
      throw err;
    }
  },
};

module.exports = StudyToolService;
