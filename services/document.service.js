const path = require('path');
const config = require('../config');
const DocumentModel = require('../models/document.model');
const SubjectModel = require('../models/subject.model');
const ChapterModel = require('../models/chapter.model');
const ChunkModel = require('../models/chunk.model');
const ChatSessionModel = require('../models/chatSession.model');
const ChatMessageModel = require('../models/chatMessage.model');
const SubjectService = require('./subject.service');
const StorageService = require('./storage.service');
const AIService = require('./ai.service');
const cloudinary = require('../config/cloudinary');
const { extractPages, cleanExtractedText } = require('../helpers/textExtractor.helper');
const { isGeminiPdfAvailable, extractSpecificPagesWithGemini } = require('../helpers/geminiPdf.helper');
const { chunkPages } = require('../helpers/chunker.helper');
const DOCUMENT_STATUS = require('../core/constants/documentStatus');
const { BadRequestError, NotFoundError } = require('../core/response/error-response');

function isCloudinaryConfigured() {
  return Boolean(
    config.cloudinary.cloudName &&
      config.cloudinary.apiKey &&
      config.cloudinary.apiSecret &&
      !config.cloudinary.cloudName.includes('your_')
  );
}

function cleanTitleFromFilename(rawName) {
  if (!rawName) return '';
  const cleaned = String(rawName)
    .replace(/\.(pdf|docx|doc|md|markdown|txt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toLocaleUpperCase('vi-VN') + cleaned.slice(1);
}

function getActiveEmbedModel() {
  return config.ai.provider === 'openai' ? config.ai.openai.embedModel : config.ai.gemini.embedModel;
}

/**
 * Chia chunk từ các trang đã trích xuất (chunk_index từ 1), tạo embedding 768 chiều và lưu vào document_chunks.
 */
async function indexDocumentChunks(doc, pages, defaultChapter = null) {
  if (!doc || !pages || !pages.length) return 0;
  const rawChunks = chunkPages(pages, {
    defaultChapter: defaultChapter || doc.chapter_title || 'General',
  });
  if (!rawChunks.length) return 0;

  const embedModel = getActiveEmbedModel();
  const vectors = new Array(rawChunks.length).fill(null);

  try {
    const BATCH = 64;
    const EMBED_CONCURRENCY = 3;
    const ranges = [];
    for (let i = 0; i < rawChunks.length; i += BATCH) {
      ranges.push(i);
    }

    let cursor = 0;
    const workerCount = Math.min(EMBED_CONCURRENCY, ranges.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < ranges.length) {
          const start = ranges[cursor++];
          const slice = rawChunks.slice(start, start + BATCH).map((c) => c.content);
          const batchVectors = await AIService.embedBatch(slice);
          for (let j = 0; j < batchVectors.length; j++) {
            vectors[start + j] = batchVectors[j] || null;
          }
        }
      })
    );
  } catch (err) {
    console.warn('Embedding skipped during chunk indexing (saved text chunks without vectors):', err.message);
  }

  const rowsToInsert = rawChunks.map((c, idx) => ({
    documentId: doc.id,
    subjectId: doc.subject_id,
    chapterTitle: c.chapterTitle,
    pageNumber: c.pageNumber,
    chunkIndex: c.chunkIndex,
    content: c.content,
    embeddingModel: vectors[idx] ? embedModel : null,
    embedding: vectors[idx],
  }));

  await ChunkModel.replaceForDocument(doc.id, rowsToInsert);
  return rowsToInsert.length;
}

function buildPagesSummary(pages, previewPage) {
  const fullText = pages
    .map((p) => {
      const pageNo = p.pageNo || p.pageNumber;
      const src = p.source || 'extract';
      return `<!-- page: ${pageNo} | source: ${src} -->\n\n${p.markdown || p.content}`;
    })
    .join('\n\n');
  const targetPageIndex = Math.min(
    Math.max(0, (Number(previewPage) || 1) - 1),
    pages.length - 1
  );
  const excerptSource = (pages[targetPageIndex]?.markdown || pages[targetPageIndex]?.content || '')
    .replace(/<!--\s*page:[^>]+-->/gi, '')
    .replace(/[#*_`$]/g, '')
    .trim();
  return {
    fullText,
    previewExcerpt: excerptSource.slice(0, 280),
    totalPages: pages.length,
  };
}

async function processUploadedFileInBackground({ doc, file, previewPage, chapterTitle }) {
  try {
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');

    // Chạy SONG SONG: upload file gốc lên Cloudinary + trích xuất văn bản cục bộ bằng pdfjs-dist
    const cloudinaryPromise = isCloudinaryConfigured()
      ? StorageService.uploadBuffer(file.buffer, { fileName: file.originalname })
          .then((uploaded) => uploaded.url)
          .catch((err) => {
            console.warn('Cloudinary upload skipped:', err.message);
            return null;
          })
      : Promise.resolve(null);

    const extractPromise = extractPages(file.buffer, ext);

    const [fileUrl, extractedPages] = await Promise.all([cloudinaryPromise, extractPromise]);
    let pages = extractedPages;

    // Kiểm tra xem tài liệu có bị xóa trong lúc đang xử lý không
    const stillExists = await DocumentModel.findById(doc.id);
    if (!stillExists) return;

    const validLocalPages = pages.filter((p) => (p.markdown || p.content || '').trim().length > 0);
    const weakPages =
      ext === 'pdf' && pages.length && isGeminiPdfAvailable()
        ? pages.filter((p) => p.needsAiOcr).map((p) => p.pageNo || p.pageNumber)
        : [];

    // Lưu sớm file_url + bản trích xuất cục bộ để user có thể đọc ngay lập tức
    if (validLocalPages.length > 0 && weakPages.length > 0) {
      const initial = buildPagesSummary(validLocalPages, previewPage);
      await DocumentModel.updateStatus(doc.id, {
        processingStatus: DOCUMENT_STATUS.PROCESSING,
        contentText: initial.fullText,
        previewExcerpt: initial.previewExcerpt,
        fileUrl,
        totalPages: initial.totalPages,
        errorMessage: null,
      });
    }

    // Bước 2: Gửi song song các trang kém chất lượng (lỗi font, scan, công thức) sang Gemini OCR
    if (weakPages.length > 0) {
      try {
        const ocrMap = await extractSpecificPagesWithGemini(file.buffer, weakPages);
        pages = pages.map((p) => {
          const pageNo = p.pageNo || p.pageNumber;
          if (ocrMap.has(pageNo)) {
            return {
              ...p,
              content: ocrMap.get(pageNo),
              markdown: ocrMap.get(pageNo),
              source: 'ai_ocr',
            };
          }
          return p;
        });
      } catch (aiErr) {
        console.warn('Gemini selective page OCR fallback to local extract:', aiErr.message);
      }
    }

    pages = pages.filter((p) => (p.markdown || p.content || '').trim().length > 0);
    if (!pages.length) {
      await DocumentModel.updateStatus(doc.id, {
        processingStatus: DOCUMENT_STATUS.FAILED,
        fileUrl,
        errorMessage: 'Không trích xuất được văn bản từ tệp tải lên.',
      });
      return;
    }

    const finalSummary = buildPagesSummary(pages, previewPage);
    const updatedDoc = await DocumentModel.updateStatus(doc.id, {
      processingStatus: DOCUMENT_STATUS.INDEXED,
      contentText: finalSummary.fullText,
      previewExcerpt: finalSummary.previewExcerpt,
      fileUrl,
      totalPages: finalSummary.totalPages,
      errorMessage: null,
    });
    if (!updatedDoc) return;

    await indexDocumentChunks(updatedDoc, pages, chapterTitle || null).catch((err) => {
      console.warn('indexDocumentChunks warning:', err.message);
    });
  } catch (err) {
    console.error(`Background document processing failed (doc #${doc.id}):`, err.message);
    await DocumentModel.updateStatus(doc.id, {
      processingStatus: DOCUMENT_STATUS.FAILED,
      errorMessage: err.message,
    }).catch(() => {});
  }
}

const DocumentService = {
  assertOwner(doc, userId) {
    if (userId && doc && doc.user_id && Number(doc.user_id) !== Number(userId)) {
      throw new NotFoundError('Document not found');
    }
    return doc;
  },

  async listAll({ userId = null, subjectId, docType, search } = {}) {
    return DocumentModel.findAll({
      userId,
      subjectId: subjectId ? Number(subjectId) : null,
      docType: docType || null,
      search: search || null,
    });
  },

  async listBySubject(subjectId, user = null) {
    await SubjectService.getOwnedSubject(subjectId, user);
    return DocumentModel.findBySubjectId(Number(subjectId));
  },

  async uploadAndIndex({
    userId = null,
    subjectId,
    chapterId = null,
    chapterTitle = null,
    title,
    docType = 'PDF',
    previewPage = 1,
    contentText = null,
    file = null,
  }) {
    const resolvedSubjectId = Number(subjectId);
    if (!Number.isInteger(resolvedSubjectId) || resolvedSubjectId <= 0) {
      throw new BadRequestError('Valid subjectId is required');
    }

    await SubjectService.getOwnedSubject(resolvedSubjectId, userId ? { id: userId } : null);

    // Tự tìm hoặc tạo chương mới trong bảng chapters nếu user nhập tên chương
    let resolvedChapterId = chapterId ? Number(chapterId) : null;
    if (!resolvedChapterId && chapterTitle && chapterTitle.trim()) {
      const chapter = await ChapterModel.findOrCreateByTitle(resolvedSubjectId, chapterTitle);
      resolvedChapterId = chapter ? chapter.id : null;
    }

    const rawInputTitle = title && title.trim() ? title.trim() : '';
    const resolvedTitle = rawInputTitle
      ? /\.(pdf|docx|doc|md|markdown|txt)$/i.test(rawInputTitle)
        ? cleanTitleFromFilename(rawInputTitle)
        : rawInputTitle
      : file
        ? cleanTitleFromFilename(file.originalname)
        : '';
    if (!resolvedTitle) {
      throw new BadRequestError('Document title is required');
    }

    const fileSizeBytes = file ? file.size : 0;

    const doc = await DocumentModel.create({
      userId,
      subjectId: resolvedSubjectId,
      chapterId: resolvedChapterId,
      title: resolvedTitle,
      docType: ['PDF', 'NOTE', 'EXERCISE'].includes(docType) ? docType : 'PDF',
      fileUrl: null,
      fileSizeBytes,
      contentText: contentText || null,
      previewExcerpt: contentText ? contentText.slice(0, 260) : null,
      previewPage: Math.max(1, Number(previewPage) || 1),
      processingStatus: file ? DOCUMENT_STATUS.PROCESSING : DOCUMENT_STATUS.PENDING,
    });

    if (!file) {
      return doc;
    }

    // Trả response ngay cho client (< 100ms), xử lý Cloudinary + OCR + Embedding ở nền
    setImmediate(() => {
      processUploadedFileInBackground({
        doc,
        file,
        previewPage,
        chapterTitle,
      });
    });

    return doc;
  },

  async markOpened(documentId, userId = null, { page = null } = {}) {
    const existing = await this.getById(documentId, userId);
    const parsedPage = page !== null && page !== undefined ? Math.max(1, parseInt(page, 10) || 1) : null;
    const updated = await DocumentModel.touchLastOpened(documentId, { page: parsedPage });
    const effectivePage = parsedPage || updated?.last_read_page || existing.last_read_page || 1;
    await SubjectModel.updateLastReading(existing.subject_id, {
      documentId: existing.id,
      page: effectivePage,
    }).catch(() => {});
    return updated;
  },

  async getById(documentId, userId = null) {
    const doc = await DocumentModel.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }
    return this.assertOwner(doc, userId);
  },

  async fetchOriginalFileBuffer(documentId, userId = null) {
    const doc = await this.getById(documentId, userId);
    if (!doc.file_url) {
      throw new NotFoundError('Document does not have an uploaded file');
    }

    // Thử tải trực tiếp trước; nếu Cloudinary trả 401 (chặn PDF public), tự sinh signed download URL bằng API secret
    let response = await fetch(doc.file_url);
    if (!response.ok && doc.file_url.includes('res.cloudinary.com')) {
      const match = doc.file_url.match(/\/raw\/upload\/(?:v\d+\/)?(.+)$/);
      if (match && match[1]) {
        const publicId = decodeURIComponent(match[1]);
        const signedUrl = cloudinary.utils.private_download_url(publicId, '', {
          resource_type: 'raw',
          type: 'upload',
        });
        response = await fetch(signedUrl);
      }
    }

    if (!response.ok) {
      throw new BadRequestError(`Unable to retrieve file from storage (HTTP ${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const ext = path.extname(doc.file_url).toLowerCase();
    const contentType =
      ext === '.pdf'
        ? 'application/pdf'
        : ext === '.md' || ext === '.txt'
          ? 'text/plain; charset=utf-8'
          : response.headers.get('content-type') || 'application/octet-stream';

    return {
      buffer: Buffer.from(arrayBuffer),
      contentType,
      fileName: `${doc.title}${ext || '.pdf'}`,
    };
  },

  async reprocessText(documentId, { mode = 'auto' } = {}) {
    const doc = await this.getById(documentId);
    let cleaned = null;
    let extractedPages = [];

    if (doc.file_url) {
      try {
        const { buffer } = await this.fetchOriginalFileBuffer(documentId);
        const ext = path.extname(doc.file_url).toLowerCase().replace('.', '');
        let pages = await extractPages(buffer, ext);

        if (ext === 'pdf' && pages.length && mode !== 'layout') {
          const targetPages =
            mode === 'ai'
              ? pages.map((p) => p.pageNo || p.pageNumber)
              : pages.filter((p) => p.needsAiOcr).map((p) => p.pageNo || p.pageNumber);

          if (targetPages.length > 0 && isGeminiPdfAvailable()) {
            try {
              const ocrMap = await extractSpecificPagesWithGemini(buffer, targetPages);
              pages = pages.map((p) => {
                const pageNo = p.pageNo || p.pageNumber;
                if (ocrMap.has(pageNo)) {
                  return {
                    ...p,
                    content: ocrMap.get(pageNo),
                    markdown: ocrMap.get(pageNo),
                    source: 'ai_ocr',
                  };
                }
                return p;
              });
            } catch (aiErr) {
              if (mode === 'ai') {
                throw new BadRequestError(`Gemini PDF chuyển đổi thất bại: ${aiErr.message}`);
              }
              console.warn('Gemini selective reprocess fallback:', aiErr.message);
            }
          } else if (mode === 'ai' && !isGeminiPdfAvailable()) {
            throw new BadRequestError('Chưa cấu hình GEMINI_API_KEY trong file .env để dựng lại bằng AI.');
          }
        }

        pages = pages.filter((p) => (p.markdown || p.content || '').trim().length > 0);
        if (pages.length) {
          extractedPages = pages;
          cleaned = pages
            .map((p) => {
              const pageNo = p.pageNo || p.pageNumber;
              const src = p.source || 'extract';
              return `<!-- page: ${pageNo} | source: ${src} -->\n\n${p.markdown || p.content}`;
            })
            .join('\n\n');
        }
      } catch (err) {
        if (mode === 'ai') throw err;
        cleaned = null;
      }
    }

    if (!cleaned) {
      if (!doc.content_text) {
        throw new BadRequestError('No extracted text available to reprocess');
      }
      cleaned = cleanExtractedText(doc.content_text);
    }

    const previewExcerpt = cleaned
      .replace(/<!--\s*page:[^>]+-->/gi, '')
      .replace(/[#*_`$]/g, '')
      .trim()
      .slice(0, 280);

    const updatedDoc = await DocumentModel.updateStatus(doc.id, {
      processingStatus: DOCUMENT_STATUS.INDEXED,
      contentText: cleaned,
      previewExcerpt,
      errorMessage: null,
    });

    const pagesToIndex = extractedPages.length
      ? extractedPages
      : [{ pageNumber: 1, content: cleaned }];
    await indexDocumentChunks(updatedDoc, pagesToIndex, doc.chapter_title || null).catch((err) => {
      console.warn('reprocess indexDocumentChunks warning:', err.message);
    });

    return updatedDoc;
  },

  async getDocumentChatHistory(documentId) {
    const doc = await this.getById(documentId);
    await SubjectService.getOwnedSubject(doc.subject_id);
    const session = await ChatSessionModel.findLatestByDocument(doc.id);
    if (!session) {
      return { session: null, messages: [] };
    }
    const messages = await ChatMessageModel.listBySession(session.id, 60);
    return { session, messages };
  },

  async clearDocumentChatHistory(documentId) {
    const doc = await this.getById(documentId);
    await SubjectService.getOwnedSubject(doc.subject_id);
    await ChatSessionModel.deleteByDocument(doc.id);
    return { cleared: true };
  },

  async streamDocumentQA({ documentId, question, history = [], onEvent }) {
    const cleanQ = (question || '').trim();
    if (!cleanQ) {
      throw new BadRequestError('Vui lòng nhập câu hỏi');
    }

    const doc = await this.getById(documentId);
    // LƯU Ý 3: luôn kiểm tra môn học trước khi truy vấn RAG trên document_chunks
    await SubjectService.getOwnedSubject(doc.subject_id);

    // Tạo hoặc lấy phiên chat gắn với tài liệu này và lưu câu hỏi của user
    const session = await ChatSessionModel.findOrCreateByDocument({
      documentId: doc.id,
      subjectId: doc.subject_id,
      title: doc.title,
    });
    const dbMessages = await ChatMessageModel.listBySession(session.id, 12);
    await ChatMessageModel.create({
      sessionId: session.id,
      role: 'USER',
      content: cleanQ,
    });

    let context = '';
    let matchedChunks = [];
    try {
      const chunkCount = await ChunkModel.countByDocumentId(doc.id);
      if (chunkCount > 0) {
        const queryEmbedding = await AIService.embedText(cleanQ);
        matchedChunks = await ChunkModel.similaritySearchByDocument({
          documentId: doc.id,
          subjectId: doc.subject_id,
          queryEmbedding,
          limit: 6,
        });
        if (matchedChunks.length) {
          context = matchedChunks
            .map(
              (c, i) =>
                `[Đoạn ${i + 1} | Trang ${c.page_number} | ${c.chapter_title || doc.title}]\n${c.content}`
            )
            .join('\n\n---\n\n');
        }
      }
    } catch (ragErr) {
      console.warn('Vector search fallback to document content_text:', ragErr.message);
    }

    if (!context && doc.content_text) {
      const rawText = doc.content_text;
      const markerRegex = /<!--\s*page:\s*(\d+)[^>]*-->/gi;
      const matches = [...rawText.matchAll(markerRegex)];
      const chapterPart = doc.chapter_title ? ` | Chương: ${doc.chapter_title}` : '';

      if (matches.length) {
        const parts = [];
        let totalLen = 0;
        for (let i = 0; i < matches.length; i++) {
          const pageNum = Number(matches[i][1]) || i + 1;
          const start = matches[i].index + matches[i][0].length;
          const end = i + 1 < matches.length ? matches[i + 1].index : rawText.length;
          const body = rawText.slice(start, end).trim();
          if (!body) continue;
          const block = `[Tài liệu: ${doc.title}${chapterPart} | Trang ${pageNum}]\n${body}`;
          if (totalLen + block.length > 18000 && parts.length > 0) break;
          parts.push(block);
          totalLen += block.length;
        }
        context = parts.join('\n\n---\n\n');
      } else {
        // Chia theo trang ảo (~2100 ký tự/trang khớp với trình đọc) để AI biết đúng số trang
        const parts = [];
        const sliced = rawText.slice(0, 18000);
        const pageSize = 2100;
        for (let offset = 0, pageNum = 1; offset < sliced.length; offset += pageSize, pageNum += 1) {
          const body = sliced.slice(offset, offset + pageSize).trim();
          if (body) {
            parts.push(`[Tài liệu: ${doc.title}${chapterPart} | Trang ${pageNum}]\n${body}`);
          }
        }
        context = parts.join('\n\n---\n\n');
      }
    }
    if (!context) {
      throw new BadRequestError('Tài liệu này chưa có nội dung văn bản để AI trả lời');
    }

    const systemPrompt = [
      'QUY TẮC TRẢ LỜI:',
      '- Vào thẳng câu trả lời. KHÔNG chào hỏi, KHÔNG giới thiệu tên bạn hay tên website.',
      '- Viết văn bản thuần (plain text). KHÔNG dùng ký hiệu Markdown: không *, **, #, >, `, gạch đầu dòng bằng dấu *.',
      '- Nếu cần liệt kê, dùng "1.", "2." hoặc "-" ở đầu dòng, mỗi ý một dòng ngắn.',
      '- Ngắn gọn, đúng trọng tâm câu hỏi, không lặp lại câu hỏi.',
      '- Nếu ngữ cảnh không có thông tin, trả lời đúng câu: "Tài liệu không đề cập nội dung này." và không bịa.',
      '- Không chèn trích dẫn hay số trang vào thân câu trả lời.',
      '',
      'PHẦN NGUỒN:',
      'Sau câu trả lời, nếu có dùng thông tin từ tài liệu, thêm một dòng trống rồi viết đúng mẫu:',
      '',
      'Nguồn:',
      '- <Tên tài liệu>, <Chương nếu có>, Trang <số trang>',
      '',
      'Mỗi nguồn một dòng, không trùng lặp. Chỉ ghi nguồn thực sự được dùng. Nếu không có chương thì bỏ phần chương. Nếu không dùng tài liệu nào thì không viết phần "Nguồn:".',
      '',
      `THÔNG TIN TÀI LIỆU: Tên tài liệu = "${doc.title}"${doc.chapter_title ? `, Chương = "${doc.chapter_title}"` : ''}.`,
      '',
      'NGỮ CẢNH TÀI LIỆU:',
      context,
    ].join('\n');

    const safeHistory = dbMessages.length
      ? dbMessages.slice(-6).map((m) => ({
          role: String(m.role).toLowerCase() === 'assistant' ? 'assistant' : 'user',
          content: String(m.content || ''),
        }))
      : Array.isArray(history)
        ? history
            .slice(-6)
            .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.content)
            .map((m) => ({ role: m.role, content: String(m.content) }))
        : [];

    const messages = [...safeHistory, { role: 'user', content: cleanQ }];

    const fullAnswer = await AIService.streamChat({
      systemPrompt,
      messages,
      onToken: (token) => onEvent('token', { token }),
    });

    // Trích mảng citations (không phụ thuộc chunk_id): [{ document_id, page, snippet }]
    const citations = [];
    const seenPages = new Set();
    const pageMatches = [...String(fullAnswer || '').matchAll(/Trang\s+(\d+)/gi)];
    for (const pm of pageMatches) {
      const p = Number(pm[1]);
      if (p > 0 && !seenPages.has(p)) {
        seenPages.add(p);
        const chunkHit = matchedChunks.find((c) => Number(c.page_number) === p);
        citations.push({
          document_id: doc.id,
          page: p,
          snippet: chunkHit ? chunkHit.content.slice(0, 160) : '',
        });
      }
    }

    const savedMsg = await ChatMessageModel.create({
      sessionId: session.id,
      role: 'ASSISTANT',
      content: fullAnswer,
      citations,
    });

    onEvent('done', {
      sessionId: session.id,
      messageId: savedMsg.id,
      answer: fullAnswer,
      citations,
      timestamp: savedMsg.created_at || new Date().toISOString(),
    });
  },

  async summarizeDocument(documentId) {
    const doc = await this.getById(documentId);
    const context = (doc.content_text || '').slice(0, 18000);
    if (!context) {
      throw new BadRequestError('Tài liệu này chưa có nội dung văn bản để tóm tắt');
    }

    const prompt = `Hãy tóm tắt tài liệu học tập "${doc.title}" (Môn: ${doc.subject_name || 'Chung'}) bằng tiếng Việt, trả về JSON đúng cấu trúc sau:
{
  "overview": "Đoạn tóm tắt tổng quan ngắn gọn 2-3 câu",
  "keyPoints": ["Ý chính 1", "Ý chính 2", "Ý chính 3", "Ý chính 4", "Ý chính 5"],
  "keywords": ["Từ khóa 1", "Từ khóa 2", "Từ khóa 3", "Từ khóa 4"]
}

NỘI DUNG TÀI LIỆU:
${context}`;

    const result = await AIService.generateJSON(prompt);
    return {
      overview: result.overview || '',
      keyPoints: Array.isArray(result.keyPoints) ? result.keyPoints : [],
      keywords: Array.isArray(result.keywords) ? result.keywords : [],
      generatedAt: new Date().toISOString(),
    };
  },

  async update(documentId, { subjectId, chapterId, chapterTitle, title, docType, previewPage }, userId = null) {
    const existing = await this.getById(documentId, userId);

    const resolvedSubjectId = subjectId ? Number(subjectId) : existing.subject_id;
    await SubjectService.getOwnedSubject(resolvedSubjectId, userId ? { id: userId } : null);

    let resolvedChapterId = existing.chapter_id;
    if (chapterTitle !== undefined) {
      const cleanTitle = (chapterTitle || '').trim();
      if (!cleanTitle) {
        resolvedChapterId = null;
      } else {
        const chapter = await ChapterModel.findOrCreateByTitle(resolvedSubjectId, cleanTitle);
        resolvedChapterId = chapter ? chapter.id : null;
      }
    } else if (chapterId !== undefined) {
      resolvedChapterId = chapterId ? Number(chapterId) : null;
    }

    return DocumentModel.update(documentId, {
      subjectId: resolvedSubjectId,
      chapterId: resolvedChapterId,
      title: title ?? existing.title,
      docType: docType ?? existing.doc_type,
      previewPage: previewPage ?? existing.preview_page,
    });
  },

  async remove(documentId, userId = null) {
    await this.getById(documentId, userId);
    return DocumentModel.delete(documentId);
  },
};

module.exports = DocumentService;
