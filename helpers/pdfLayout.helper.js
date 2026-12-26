/**
 * Trích xuất PDF từng trang bằng pdfjs-dist (kèm số trang, kích thước trang & chấm điểm chất lượng):
 *  - Ghép chữ trong cùng dòng theo toạ độ thực tế (không dính chữ).
 *  - Loại chú thích chân trang / logo / tiêu đề lặp lại (chữ nhỏ hơn hẳn cỡ chữ thân bài).
 *  - Nhận diện tiêu đề thật bằng cỡ chữ lớn hơn hoặc font in đậm -> gắn "## " / "### ".
 *  - Chấm điểm chất lượng từng trang để quyết định trang nào cần gửi Gemini (AI OCR):
 *      + Nhiều ký tự lạ (\uFFFD, vùng Private Use Area \uE000-\uF8FF, ký tự bảng mã cũ)
 *      + Ít chữ so với kích thước trang (nghi là trang scan / ảnh)
 *      + Nhiều công thức toán học (phân số, căn, tích phân, toán tử...)
 */

let pdfjsPromise = null;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return pdfjsPromise;
}

const WORD_RE = /[A-Za-zÀ-ỹ]{3,}/g;
const RUNNING_HEADER_RE = /^\d{1,3}\s*(?:chương|phần)\s+\d+/i;
const ITEM_START_RE =
  /^(?:\d{1,2}(?:\.\d{1,2}){0,2}[.)]?\s|[a-zđA-Z]\)\s*|\(?\d{1,2}\)\s*|[IVX]{1,4}\s*[-.)]\s*|§\s*\d|[-–—•●▪+*]\s)/;

const GARBLED_CHAR_RE = /[\uFFFD\uE000-\uF8FF\u0080-\u009F\u001e\u001f¡²¢æ×Ì€Æ÷¶½¼¾žþ]/g;
const MATH_SYMBOL_RE = /[≤≥≠≈≡⇐⇒⇔→←↔⊂⊃⊆⊇∈∉∀∃∞∫∑∏√±×÷|∂∇]/g;

function countWords(text) {
  return (text.match(WORD_RE) || []).length;
}

async function getPdfPageCount(buffer) {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const count = pdf.numPages || 1;
  await loadingTask.destroy();
  return count;
}

async function collectRawPages(buffer) {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdf = await loadingTask.promise;
  const rawPages = [];

  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();

      const items = tc.items
        .filter((i) => typeof i.str === 'string' && i.str.length > 0 && Array.isArray(i.transform))
        .map((i) => ({
          str: i.str,
          x: i.transform[4],
          y: i.transform[5],
          w: Number(i.width) || 0,
          fs: Math.hypot(i.transform[0], i.transform[1]) || Number(i.height) || 10,
          font: i.fontName || '',
        }));

      rawPages.push({
        pageNo,
        width: viewport.width || 595,
        height: viewport.height || 842,
        items,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  return rawPages;
}

function computeStats(rawPages) {
  const sizeChars = new Map();
  const fontChars = new Map();
  const fontItems = new Map();

  for (const page of rawPages) {
    for (const it of page.items) {
      const key = Math.round(it.fs * 2) / 2;
      sizeChars.set(key, (sizeChars.get(key) || 0) + it.str.length);
      fontChars.set(it.font, (fontChars.get(it.font) || 0) + it.str.length);
      fontItems.set(it.font, (fontItems.get(it.font) || 0) + 1);
    }
  }

  let bodyFs = 12;
  let best = -1;
  for (const [fs, chars] of sizeChars) {
    if (chars > best) {
      best = chars;
      bodyFs = fs;
    }
  }

  const markFonts = new Set();
  for (const [font, items] of fontItems) {
    if ((fontChars.get(font) || 0) / items < 1.6) markFonts.add(font);
  }

  const bodyFontChars = new Map();
  for (const page of rawPages) {
    for (const it of page.items) {
      if (Math.abs(it.fs - bodyFs) <= 0.75 && !markFonts.has(it.font)) {
        bodyFontChars.set(it.font, (bodyFontChars.get(it.font) || 0) + it.str.length);
      }
    }
  }

  let bodyFont = null;
  best = -1;
  for (const [font, chars] of bodyFontChars) {
    if (chars > best) {
      best = chars;
      bodyFont = font;
    }
  }

  return { bodyFs, bodyFont, markFonts };
}

function buildLines(items) {
  const lines = [];
  let cur = null;

  for (const it of items) {
    if (cur) {
      const dy = Math.abs(cur.lastY - it.y);
      if (dy < 0.6 * Math.max(cur.lastFs, it.fs)) {
        const gap = it.x - cur.lastRight;
        const needSpace = gap > it.fs * 0.17 && !/\s$/.test(cur.text) && !/^\s/.test(it.str);
        cur.text += (needSpace ? ' ' : '') + it.str;
        cur.items.push(it);
        cur.lastRight = it.x + it.w;
        cur.lastY = it.y;
        cur.lastFs = it.fs;
        continue;
      }
    }
    cur = {
      text: it.str,
      items: [it],
      y: it.y,
      lastY: it.y,
      lastFs: it.fs,
      lastRight: it.x + it.w,
    };
    lines.push(cur);
  }

  return lines;
}

function dominantFontSize(line) {
  const bySize = new Map();
  for (const it of line.items) {
    const key = Math.round(it.fs * 2) / 2;
    bySize.set(key, (bySize.get(key) || 0) + it.str.length);
  }
  let fs = 0;
  let best = -1;
  for (const [size, chars] of bySize) {
    if (chars > best) {
      best = chars;
      fs = size;
    }
  }
  return fs;
}

function isFormulaLike(text) {
  return (text.match(/[=≤≥≠⇒⇐⇔→∈⊂|∑∫√]/g) || []).length >= 2;
}

function headingMarker(line, stats) {
  const text = line.text.trim();
  if (text.length < 3 || text.length > 110) return '';
  if (isFormulaLike(text)) return '';

  const ratio = line.fs / stats.bodyFs;
  if (ratio >= 1.25) return '## ';
  if (ratio >= 1.1) return '### ';

  if (!stats.bodyFont || countWords(text) < 2) return '';
  let total = 0;
  let nonBody = 0;
  for (const it of line.items) {
    const len = it.str.trim().length;
    if (len < 2 || stats.markFonts.has(it.font)) continue;
    total += len;
    if (it.font !== stats.bodyFont) nonBody += len;
  }
  if (total >= 6 && nonBody / total >= 0.85) return '### ';
  return '';
}

function normalizeKey(text) {
  return text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Đánh giá chất lượng trích xuất của 1 trang PDF để quyết định có cần gửi Gemini OCR không
 */
function assessPageQuality({ rawJoinedText, width, height }) {
  const text = (rawJoinedText || '').trim();
  const nonWsLen = text.replace(/\s+/g, '').length;
  const pageArea = Math.max(1, width * height);
  const reasons = [];

  // 1. Ký tự lỗi / Private Use Area / bảng mã cũ
  const garbledMatches = text.match(GARBLED_CHAR_RE) || [];
  if (garbledMatches.length >= 4 || (nonWsLen > 0 && garbledMatches.length / nonWsLen > 0.015)) {
    reasons.push('garbled_chars');
  }

  // 2. Ít chữ so với diện tích trang (nghi là trang scan / hình ảnh)
  if (pageArea > 200000 && nonWsLen < 60) {
    reasons.push('low_text_scan');
  }

  // 3. Mật độ công thức toán học cao
  const mathMatches = text.match(MATH_SYMBOL_RE) || [];
  if (mathMatches.length >= 10 || (nonWsLen > 40 && mathMatches.length / nonWsLen > 0.025)) {
    reasons.push('heavy_math');
  }

  return {
    needsAiOcr: reasons.length > 0,
    reasons,
    charCount: nonWsLen,
  };
}

async function extractPdfLayoutPages(buffer) {
  const rawPages = await collectRawPages(buffer);
  if (!rawPages.length) return [];

  const stats = computeStats(rawPages);
  const pagesLines = rawPages.map((page) => {
    const lines = buildLines(page.items);
    for (const line of lines) {
      line.fs = dominantFontSize(line);
      line.text = line.text.replace(/\s+$/g, '');
    }
    return { ...page, lines };
  });

  // Tiêu đề / chân trang lặp lại ở nhiều trang
  const keyPages = new Map();
  pagesLines.forEach((page, pageIdx) => {
    for (const line of page.lines) {
      const key = normalizeKey(line.text);
      if (key.length < 4) continue;
      if (!keyPages.has(key)) keyPages.set(key, new Set());
      keyPages.get(key).add(pageIdx);
    }
  });
  const repeatThreshold = Math.max(3, Math.ceil(rawPages.length * 0.4));
  const repeatedKeys = new Set();
  if (rawPages.length >= 4) {
    for (const [key, set] of keyPages) {
      if (set.size >= repeatThreshold) repeatedKeys.add(key);
    }
  }

  const smallLimit = stats.bodyFs * 0.86;

  return pagesLines.map((page) => {
    const rawJoinedText = page.items.map((i) => i.str).join('');
    const quality = assessPageQuality({
      rawJoinedText,
      width: page.width,
      height: page.height,
    });

    const out = [];
    let prevKept = null;
    let lastHeading = '';

    const nonEmpty = page.lines.filter((l) => l.text.trim());
    const edgeLines = new Set();
    [nonEmpty[0], nonEmpty[1], nonEmpty[nonEmpty.length - 2], nonEmpty[nonEmpty.length - 1]].forEach(
      (l) => {
        if (!l) return;
        const t = l.text.trim();
        if (/^\d{1,3}\.?$/.test(t)) {
          edgeLines.add(l);
          return;
        }
        if (countWords(t) >= 3 && (/\s\d{1,3}$/.test(t) || /^\d{1,3}\s*(?:chương|phần|§)/i.test(t))) {
          edgeLines.add(l);
        }
      }
    );
    const lines = page.lines.filter((l) => !edgeLines.has(l));

    for (const line of lines) {
      const text = line.text.trim();
      if (!text) continue;

      if (line.fs < smallLimit && countWords(text) >= 2) continue;
      if (repeatedKeys.has(normalizeKey(text)) || RUNNING_HEADER_RE.test(text)) continue;

      const gapAbove = prevKept ? prevKept.y - line.y : 0;
      const marker = headingMarker(line, stats);
      const startsNewItem = ITEM_START_RE.test(text);
      const canMergeHeading =
        marker &&
        lastHeading === marker &&
        !startsNewItem &&
        gapAbove <= stats.bodyFs * 2.8 &&
        out.length &&
        out[out.length - 1].startsWith(marker);

      if (!canMergeHeading && prevKept && gapAbove > stats.bodyFs * 2.1) out.push('');

      if (canMergeHeading) {
        out[out.length - 1] += ` ${text}`;
      } else {
        out.push(`${marker}${text}`);
      }
      lastHeading = marker;
      prevKept = line;
    }

    return {
      pageNo: page.pageNo,
      rawText: out.join('\n'),
      needsAiOcr: quality.needsAiOcr,
      reasons: quality.reasons,
      charCount: quality.charCount,
    };
  });
}

module.exports = {
  extractPdfLayoutPages,
  getPdfPageCount,
  assessPageQuality,
};
