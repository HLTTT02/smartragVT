const fs = require('fs');
const os = require('os');
const path = require('path');
const { GoogleGenAI, createUserContent, createPartFromUri } = require('@google/genai');
const config = require('../config');
const { getPdfPageCount } = require('./pdfLayout.helper');

const PAGES_PER_BATCH = 8;
const OCR_CONCURRENCY = 3;

function isGeminiPdfAvailable() {
  const key = config.ai.gemini.apiKey || '';
  return Boolean(
    config.ai.gemini.useGeminiPdf &&
      key &&
      !key.includes('your_') &&
      !key.includes('placeholder')
  );
}

function buildSpecificPagesPrompt(pageNumbers) {
  const listStr = pageNumbers.join(', ');
  const rangeLabel = pageNumbers.length === 1 ? `trang ${listStr}` : `các trang ${listStr}`;

  return [
    `Chuyển ${rangeLabel} của tài liệu sang Markdown, chép nguyên văn, không tóm tắt, không sửa, không bỏ sót.`,
    'Giữ nguyên tiêu đề (dùng #, ##, ###), chữ in đậm (**), in nghiêng (*), danh sách, bảng.',
    'Một đoạn văn là một đoạn Markdown liền mạch (không ngắt dòng cứng giữa câu).',
    'Công thức toán/lý viết bằng LaTeX: $...$ cho công thức trong dòng, $$...$$ cho công thức riêng dòng.',
    'Bỏ số trang, đầu trang, chân trang lặp lại.',
    `Trước nội dung mỗi trang, chèn đúng một dòng đánh dấu: <!-- page: N --> (chỉ xuất đúng các trang: ${listStr}).`,
    'Chỉ trả về Markdown, không thêm lời giải thích hay khung code ```markdown.',
  ].join('\n');
}

function stripOuterCodeFence(markdown) {
  let out = (markdown || '').trim();
  out = out.replace(/^```(?:markdown|md)?\s*\n/i, '').replace(/\n```\s*$/i, '');
  return out.trim();
}

function normalizeHardLineBreaks(markdown) {
  return (markdown || '')
    .replace(/\r\n/g, '\n')
    .replace(/-\n(?=\p{Ll})/gu, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseSpecificPagesOutput(markdown, requestedPages) {
  const cleaned = normalizeHardLineBreaks(stripOuterCodeFence(markdown));
  const result = new Map();
  if (!cleaned) return result;

  const markerRegex = /<!--\s*page:\s*(\d+)\s*-->/gi;
  const matches = [...cleaned.matchAll(markerRegex)];

  if (!matches.length) {
    if (requestedPages.length === 1) {
      result.set(requestedPages[0], cleaned);
    }
    return result;
  }

  for (let i = 0; i < matches.length; i++) {
    const pageNum = Number(matches[i][1]);
    const contentStart = matches[i].index + matches[i][0].length;
    const contentEnd = i + 1 < matches.length ? matches[i + 1].index : cleaned.length;
    const content = cleaned.slice(contentStart, contentEnd).trim();
    if (content && requestedPages.includes(pageNum)) {
      result.set(pageNum, content);
    }
  }

  return result;
}

/**
 * Chỉ gửi các trang PDF được chỉ định (những trang bị lỗi font, scan, hoặc nhiều công thức)
 * cho Gemini theo cụm tối đa 4 trang -> trả về Map<pageNo, markdown>.
 */
async function extractSpecificPagesWithGemini(buffer, pageNumbers) {
  const uniquePages = [...new Set((pageNumbers || []).map(Number).filter((n) => n > 0))].sort(
    (a, b) => a - b
  );
  if (!uniquePages.length || !isGeminiPdfAvailable()) {
    return new Map();
  }

  const tmpPath = path.join(
    os.tmpdir(),
    `smartrag-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`
  );
  await fs.promises.writeFile(tmpPath, buffer);

  const ai = new GoogleGenAI({ apiKey: config.ai.gemini.apiKey });
  let uploadedFile = null;
  const pageMap = new Map();

  try {
    uploadedFile = await ai.files.upload({
      file: tmpPath,
      config: { mimeType: 'application/pdf' },
    });

    const batches = [];
    for (let i = 0; i < uniquePages.length; i += PAGES_PER_BATCH) {
      batches.push(uniquePages.slice(i, i + PAGES_PER_BATCH));
    }

    let cursor = 0;
    const workerCount = Math.min(OCR_CONCURRENCY, batches.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < batches.length) {
          const batch = batches[cursor++];
          const res = await ai.models.generateContent({
            model: config.ai.gemini.pdfModel,
            contents: createUserContent([
              createPartFromUri(uploadedFile.uri, uploadedFile.mimeType),
              buildSpecificPagesPrompt(batch),
            ]),
          });

          const batchMap = parseSpecificPagesOutput(res.text || '', batch);
          for (const [pageNo, md] of batchMap.entries()) {
            pageMap.set(pageNo, md);
          }
        }
      })
    );

    return pageMap;
  } finally {
    await fs.promises.unlink(tmpPath).catch(() => {});
    if (uploadedFile?.name) {
      await ai.files.delete({ name: uploadedFile.name }).catch(() => {});
    }
  }
}

async function extractPdfWithGemini(buffer) {
  if (!isGeminiPdfAvailable()) return null;
  const totalPages = await getPdfPageCount(buffer);
  const allPageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
  const pageMap = await extractSpecificPagesWithGemini(buffer, allPageNumbers);

  return allPageNumbers
    .filter((p) => pageMap.has(p))
    .map((p) => ({
      pageNo: p,
      pageNumber: p,
      content: pageMap.get(p),
      markdown: pageMap.get(p),
      source: 'ai_ocr',
    }));
}

module.exports = {
  isGeminiPdfAvailable,
  extractSpecificPagesWithGemini,
  extractPdfWithGemini,
};
