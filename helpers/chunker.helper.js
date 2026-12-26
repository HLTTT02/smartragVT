const CHAPTER_REGEX = /^(?:#{1,3}\s+|chapter\s+\d+[:.\-\s]*|chương\s+\d+[:.\-\s]*)(.+)$/im;

function detectChapterTitle(text, fallback = 'General') {
  const lines = text.split('\n').slice(0, 8);
  for (const line of lines) {
    const trimmed = line.trim();
    const match = trimmed.match(CHAPTER_REGEX);
    if (match) {
      return trimmed.replace(/^#{1,3}\s+/, '').slice(0, 255);
    }
  }
  return fallback;
}

/**
 * Cắt nội dung các trang thành từng chunk kèm page_number & chapter_title.
 * LƯU Ý: chunkIndex luôn bắt đầu từ 1 (khớp ràng buộc CHECK (chunk_index > 0) trong document_chunks).
 */
function chunkPages(pages, { chunkSize = 900, chunkOverlap = 150, defaultChapter = 'General' } = {}) {
  const chunks = [];
  let chunkIndex = 1;
  let currentChapter = defaultChapter || 'General';

  for (const page of pages) {
    const text = String(page.markdown || page.content || '').trim();
    if (!text) continue;

    const pageNumber = Math.max(1, Number(page.pageNumber || page.pageNo) || 1);
    currentChapter = detectChapterTitle(text, currentChapter);

    if (text.length <= chunkSize) {
      chunks.push({
        chunkIndex: chunkIndex++,
        pageNumber,
        chapterTitle: currentChapter,
        content: text,
      });
      continue;
    }

    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + chunkSize, text.length);
      if (end < text.length) {
        const lastPeriod = text.lastIndexOf('. ', end);
        const lastSpace = text.lastIndexOf(' ', end);
        if (lastPeriod > start + chunkSize * 0.5) {
          end = lastPeriod + 1;
        } else if (lastSpace > start + chunkSize * 0.5) {
          end = lastSpace;
        }
      }

      const slice = text.slice(start, end).trim();
      if (slice) {
        currentChapter = detectChapterTitle(slice, currentChapter);
        chunks.push({
          chunkIndex: chunkIndex++,
          pageNumber,
          chapterTitle: currentChapter,
          content: slice,
        });
      }

      if (end >= text.length) break;
      start = Math.max(0, end - chunkOverlap);
    }
  }

  return chunks;
}

module.exports = {
  chunkPages,
  detectChapterTitle,
};
