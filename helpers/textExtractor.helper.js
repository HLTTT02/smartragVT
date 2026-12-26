const { extractPdfLayoutPages } = require('./pdfLayout.helper');
const mammoth = require('mammoth');
const { BadRequestError } = require('../core/response/error-response');

const CHARS_PER_VIRTUAL_PAGE = 2500;

const HEADING_REGEX = /^(?:phần\s+[ivx\d]+|chương\s+[ivx\d]+|bài\s+\d+|mục\s+\d+|§\s*\d+|[IVX]{1,4}\s*[-.]\s+\S)/i;
const NUMBERED_HEADING_REGEX = /^\d+(?:\.\d+)*\.\s+\S/;
// Mục liệt kê: a) b) c) · 1) 2) · (1) · i) ii) · gạch đầu dòng · a. b. · 1.1 · 1.1.2
const LIST_ITEM_REGEX =
  /^(?:\(?[a-zA-Zđ]\)\s*\S|\(?\d{1,2}\)\s*\S|\(?[ivx]{1,4}\)\s*\S|[-–—•●▪◦+*]\s+\S|[a-zđ]\.\s+(?=[A-ZÀ-Ỹa-zà-ỹ])|\d{1,2}\.\d{1,2}(?:\.\d{1,2})?\.?\s+\S)/;
// Tiêu đề đã được đánh dấu từ bước trích xuất bố cục (hoặc Markdown): "## " / "### "
const MARKED_HEADING_REGEX = /^#{1,3}\s+\S/;
const STANDALONE_PAGE_NUM_REGEX = /^(?:trang\s*\d+|[-–—]\s*\d+\s*[-–—]|\d{1,4}|\.+|•)$/i;
const RUNNING_HEADER_REGEX = /^\d{1,3}\s*(?:chương|phần)\s+\d+/i;
const MATH_SIGNAL_REGEX = /[≤≥≠⇐⇒⇒→⊂⊃∈∉∀∃∞∫∑√±×÷|]/;

function looksLikeLegacyEncoding(text) {
  if (!text) return false;
  const legacyMatches = text.match(/[\u001e\u001f\u0080-\u009f¡²¢æ×Ì€Æ÷¶½¼¾žþ\u00a0]/g);
  return Boolean(legacyMatches && legacyMatches.length >= 2);
}

/**
 * Sửa lỗi bảng mã cũ (VNTEX / VISCII / TCVN3) thường gặp trong giáo trình Toán / Khoa học PDF
 */
function repairLegacyVietnamese(text) {
  let out = text;

  // Thay C1 control chars từ Windows-1252/VNTEX (\u0080 = À, \u009e = Ĩ)
  out = out
    .replace(/\u0080/g, 'À')
    .replace(/\u0081/g, 'Á')
    .replace(/\u0082/g, 'Ã')
    .replace(/\u009d/g, 'Í')
    .replace(/\u009e/g, 'Ĩ')
    .replace(/(CHƯƠNG|PHẦN|BÀI|MỤC|Chương|Phần|Bài|Mục)(\d)/g, '$1 $2');

  // Thay \u00a0 (non-breaking space) dùng làm chữ "à" trong font VNTEX cũ
  out = out
    .replace(/([a-zA-ZđĐ])\u00a0([a-zA-ZđĐ])/g, '$1à$2')
    .replace(/(?<![A-Za-zÀ-ỹ])([mvlhntbcđdMVLHNTBCĐD])\u00a0(?=\s|[.,;:?!)]|$)/g, '$1à')
    .replace(/\u00a0/g, ' ');

  // Ký tự có dấu bị mã hóa sai trong bảng mã cũ (dùng lookaround Unicode thay cho \b)
  out = out
    .replace(/CH×ÌNG|CHƯÌNG|Ch÷ìng|CH÷ÌNG/g, (m) => (m[0] === 'C' && m[1] === 'H' ? 'CHƯƠNG' : 'Chương'))
    .replace(/L×ỢC/g, 'LƯỢC')
    .replace(/S\s*Ì\s*LƯỢC/g, 'SƠ LƯỢC')
    .replace(/H\s*€\s*M/g, 'HÀM')
    .replace(/HO\s*€\s*N/g, 'HOÀN')
    .replace(/(?<![A-Za-zÀ-ỹ])V\s*€(?![A-Za-zÀ-ỹ])/g, 'VÀ')
    .replace(/L\s*Æ\s*GIC/gi, 'LÔGIC')
    .replace(/YẾU\s*TỐ\s*LÔGIC/gi, 'YẾU TỐ LÔGIC')
    .replace(/(?<![A-Za-zÀ-ỹ])C\s+C(?![A-Za-zÀ-ỹ])/g, 'CÁC')
    .replace(/(?<![A-Za-zÀ-ỹ])X\s+C\s+ĐỊNH/g, 'XÁC ĐỊNH')
    .replace(/(?<![A-Za-zÀ-ỹ])GI\s+TRỊ/g, 'GIÁ TRỊ')
    .replace(/(?<![A-Za-zÀ-ỹ])KH\s+I\s+NIỆM/g, 'KHÁI NIỆM')
    .replace(/(?<![A-Za-zÀ-ỹ])T\s+NH\s+CHẤT/g, 'TÍNH CHẤT')
    .replace(/khæng/gi, 'không')
    .replace(/thæng/gi, 'thông')
    .replace(/cì\s*bản/gi, 'cơ bản')
    .replace(/chỉnhắc/gi, 'chỉ nhắc')
    .replace(/\u001e/g, 'Đ')
    .replace(/\u001f/g, 'đ')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])÷([a-zA-Zà-ỹÀ-Ỹ])/g, '$1ư$2')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])÷(?=\s|[.,;:?!)]|$)/g, '$1ư')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])¶([a-zA-Zà-ỹÀ-Ỹ])/g, '$1ê$2')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])½([a-zA-Zà-ỹÀ-Ỹ])/g, '$1í$2')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])½(?=\s|[.,;:?!)]|$)/g, '$1í')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])¼([a-zA-Zà-ỹÀ-Ỹ])/g, '$1ì$2')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])¼(?=\s|[.,;:?!)]|$)/g, '$1ì')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])¾([a-zA-Zà-ỹÀ-Ỹ])/g, '$1ĩ$2')
    .replace(/ž/g, 'Ĩ')
    .replace(/þ/g, 'ý')
    .replace(/¡/g, 'á')
    .replace(/([a-zA-Zà-ỹÀ-Ỹ])²([a-zA-Zà-ỹÀ-Ỹ])/g, '$1é$2')
    .replace(/¢/g, 'â')
    .replace(/æ/g, 'ô')
    .replace(/Æ/g, 'Ô')
    .replace(/€/g, 'À')
    .replace(/([A-ZÀ-Ỹ])×([A-ZÀ-Ỹ])/g, '$1Ư$2')
    .replace(/(?<![A-Za-zÀ-ỹ])hìn(?![A-Za-zÀ-ỹ])/g, 'hơn')
    .replace(/(?<![A-Za-zÀ-ỹ])đìn(?![A-Za-zÀ-ỹ])/g, 'đơn')
    .replace(/(?<![A-Za-zÀ-ỹ])Chó\s+ý(?![A-Za-zÀ-ỹ])/g, 'Chú ý')
    .replace(/(?<![A-Za-zÀ-ỹ])đâ(?![A-Za-zÀ-ỹ])/g, 'đã')
    .replace(/(?<![A-Za-zÀ-ỹ])câ(?![A-Za-zÀ-ỹ])/g, 'có')
    .replace(/(?<![A-Za-zÀ-ỹ])nâi(?![A-Za-zÀ-ỹ])/g, 'nói')
    .replace(/(?<![A-Za-zÀ-ỹ])rã(?![A-Za-zÀ-ỹ])/g, 'rõ')
    .replace(/(?<![A-Za-zÀ-ỹ])cán(?![A-Za-zÀ-ỹ])/g, 'còn')
    .replace(/(?<![A-Za-zÀ-ỹ])Cán(?![A-Za-zÀ-ỹ])/g, 'Còn')
    .replace(/(?<![A-Za-zÀ-ỹ])dây số(?![A-Za-zÀ-ỹ])/g, 'dãy số')
    // Chữ HOA bị mất dấu do font cũ (Á, Í, À, Ĩ, Ò, Ô ...)
    .replace(/(?<![A-Za-zÀ-ỹ])CC(?![A-Za-zÀ-ỹ])/g, 'CÁC')
    .replace(/(?<![A-Za-zÀ-ỹ])TNH(?![A-Za-zÀ-ỹ])/g, 'TÍNH')
    .replace(/(?<![A-Za-zÀ-ỹ])XC(?![A-Za-zÀ-ỹ])/g, 'XÁC')
    .replace(/(?<![A-Za-zÀ-ỹ])KHI(?=\s+NIỆM)/g, 'KHÁI')
    .replace(/(?<![A-Za-zÀ-ỹ])GI(?=\s+TRỊ)/g, 'GIÁ')
    .replace(/(?<![A-Za-zÀ-ỹ])HON(?![A-Za-zÀ-ỹ])/g, 'HOÀN')
    .replace(/(?<=[A-ZÀ-Ỹ] )V(?= [A-ZÀ-Ỹ]|\s*$)/gm, 'VÀ')
    .replace(/(?<=[A-ZÀ-Ỹ])V$/gm, 'VÀ')
    .replace(/(?<![A-Za-zÀ-ỹ])TUẦN HOÀN/g, 'TUẦN HOÀN')
    .replace(/NGHA(?![A-Za-zÀ-ỹ])/g, 'NGHĨA')
    .replace(/(?<![A-Za-zÀ-ỹ])ĐÃ(?![A-Za-zÀ-ỹ])/g, 'ĐÃ');

  return out;
}

/**
 * Sửa lỗi tách khoảng trắng giữa âm tiết tiếng Việt do kerning PDF
 * Dùng lookaround Unicode đầy đủ để KHÔNG ghép nhầm 2 từ riêng biệt (VD: "ở cả", "là chữ")
 */
function fixBrokenVietnameseSpaces(text) {
  return text
    .replace(
      /(?<![A-Za-zÀ-ỹ])([bcdfghklmnpqrstvwxđBCDFGHKLMNPQRSTVWXĐ])\s+([àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ][a-zà-ỹ]*)(?![A-Za-zÀ-ỹ])/g,
      '$1$2'
    )
    .replace(
      /([àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ])\s+(ng|nh|ch|[nmctp])(?=\s|[.,;:?!)\]]|$)/g,
      '$1$2'
    )
    .replace(
      /(?<![A-Za-zÀ-ỹ])(tri|chi|thi|nhi|nghi|phi|khi|gi|Tri|Chi|Thi)\s+(ết|ến|ếp|ện|ệt|êu|ều|ểu|ễu|ệu)(?![A-Za-zÀ-ỹ])/g,
      '$1$2'
    );
}

/**
 * Chuẩn hóa ký hiệu Toán học, biến số dính chữ tiếng Việt, bullet inline và dấu chấm thừa
 */
function normalizeMathAndSymbols(text) {
  let out = text;

  // Tách số dính liền từ khóa tiêu đề: "CHƯƠNG1" -> "CHƯƠNG 1"
  out = out.replace(/(CHƯƠNG|PHẦN|BÀI|MỤC|Chương|Phần|Bài|Mục)(\d)/g, '$1 $2');

  // Tách biến Toán viết HOA dính giữa chữ tiếng Việt: "tậpQtuy" -> "tập Q tuy"
  out = out.replace(/([a-zà-ỹ])([A-Z])(?=[a-zà-ỹ])/g, '$1 $2 ');

  // Tách biến Toán thường dính ngay trước ký hiệu toán: "ánh xạf:X→R" -> "ánh xạ f:X→R", "hoặcx≤−A" -> "hoặc x≤−A"
  out = out.replace(/([a-zà-ỹ]{2,})([fghxyz])(?=\s*[:=≤≥≠<>⊂∈→(])/g, '$1 $2');

  // Tách biến Toán viết HOA dính trước từ nối tiếng Việt: "X→Rthì" -> "X→R thì", "làXcòn" -> "là X còn"
  out = out.replace(
    /([A-Z])(thì|còn|và|hoặc|nhưng|là|có|tuy|đã|với|trên|trong|khi)(?![A-Za-zÀ-ỹ])/g,
    '$1 $2'
  );

  // Tách dấu ngoặc kép bị dính sau từ: khái niệm"Triết học" -> khái niệm "Triết học"
  out = out.replace(/([a-zA-Zà-ỹÀ-Ỹ])(")([A-Za-zÀ-ỹ])/g, '$1 $2$3');

  // Xuống dòng đúng đầu các mục bài tập / lời giải / câu a. b. c. bị dính cùng một dòng
  out = out
    .replace(
      /(\S)[ \t]+(?=(?:Bài tập\s+\d+\.\d+\.|Lời giải\.|Ví dụ\s+\d+[.:]|Chứng minh\.))/g,
      '$1\n'
    )
    .replace(/([.:;])[ \t]+(?=(?:Định lý|Định nghĩa|Nhận xét|Hệ quả|Chú ý)[ .:])/g, '$1\n')
    .split('\n')
    .map((ln) => {
      // Dòng có dạng a. ... b. ... (hoặc a) ... b) ...) thì mỗi mục là một dòng riêng
      const hasA = /(?:^|[\s.:}\])])ă?a[.)][ \t]+\S/.test(ln);
      const hasB = /\Sb[.)][ \t]+\S|\sb[.)][ \t]+\S/.test(ln);
      if (hasA && hasB) {
        return ln
          .replace(/(?<=\S)[ \t]+(?=a[.)][ \t]+\S)/g, '\n')
          .replace(/(?<=[}\])\w.;,…∈Z0-9])[ \t]+(?=[b-h][.)][ \t]+\S)/g, '\n');
      }
      return ln;
    })
    .join('\n');

  // Tách các mục a) b) c) / 1) 2) bị dính cùng một dòng: "...; b) ..." -> xuống dòng trước b)
  out = out.replace(/([;:.])[ \t]+(?=(?:[b-hđ]|\d{1,2})\)[ \t]*\S)/g, '$1\n');

  // Xóa ngoặc rỗng () do glyph ngoại ngữ bị rớt khi trích xuất PDF
  out = out.replace(/\s*\(\s*\)/g, '');

  // Đưa các dấu chấm đầu dòng "•" bị dính giữa đoạn xuống dòng riêng để hiển thị gọn đẹp
  out = out.replace(/\s*•\s*/g, '\n• ');

  // Chuẩn hóa khoảng trắng quanh toán tử toán học phổ biến
  out = out
    .replace(/\s*(⇐⇒|⇒|→|≤|≥|≠|⊂|⊃|∈|∉)\s*/g, ' $1 ')
    .replace(/([A-Za-z0-9|)])\s*=\s*([A-Za-z0-9|(\-−])/g, '$1 = $2')
    .replace(/\|\s+([A-Za-z0-9+\-−\s]{1,12}?)\s+\|/g, '|$1|');

  // Sửa dấu chấm thừa: ".." hoặc ". ." ở cuối câu, hoặc dấu chấm đứng lẻ
  out = out
    .replace(/\.{4,}\s*\d*$/gm, '')
    .replace(/\s+\.\s+(?=[A-ZÀ-Ỹ])/g, '. ')
    .replace(/([.?!])\s*\./g, '$1')
    .replace(/;\s*\./g, ';')
    .replace(/,\s*\./g, ',');

  return out;
}

/**
 * Sửa lỗi chữ thường đầu câu / danh từ riêng phổ biến do font TCVN3 cũ không có chữ HOA có dấu
 * (VD trong PDF gốc: ". ở Trung Quốc" -> ". Ở Trung Quốc", "ấn Độ" -> "Ấn Độ")
 */
function fixVietnameseCapitalization(text) {
  let out = text;

  // Danh từ riêng hay bị font TCVN3 ép về chữ thường
  out = out
    .replace(/(?<![A-Za-zÀ-ỹ])ấn Độ(?![A-Za-zÀ-ỹ])/g, 'Ấn Độ')
    .replace(/(?<![A-Za-zÀ-ỹ])châu âu(?![A-Za-zÀ-ỹ])/gi, (m) => (m[0] === 'C' ? 'Châu Âu' : 'châu Âu'))
    .replace(/(?<![A-Za-zÀ-ỹ])châu á(?![A-Za-zÀ-ỹ])/gi, (m) => (m[0] === 'C' ? 'Châu Á' : 'châu Á'));

  // Viết hoa chữ cái tiếng Việt có dấu đứng ngay sau dấu kết thúc câu (. ? !)
  // Không tác động các từ viết tắt phổ biến (VD: tr., t., Nxb., V.I., Ph., a., b., ...)
  out = out.replace(
    /([.?!])(\s+)([àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ])(?=[a-zà-ỹ\s,.;:?!)]|$)/g,
    (match, punct, space, ch, offset, full) => {
      if (punct === '.') {
        const before = full.slice(Math.max(0, offset - 8), offset);
        if (/(?:^|\s)(?:tr|t|Nxb|Ph|VD|vd|TP|TS|GS|PGS|v\.v|[A-Za-z])$/.test(before)) {
          return match;
        }
      }
      return `${punct}${space}${ch.toLocaleUpperCase('vi-VN')}`;
    }
  );

  // Viết hoa chữ cái có dấu đứng đầu đoạn (không phải mục a. b.)
  out = out.replace(
    /(^|\n\n)([àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ])(?=[a-zà-ỹ\s])/g,
    (_, prefix, ch) => `${prefix}${ch.toLocaleUpperCase('vi-VN')}`
  );

  return out;
}

function isHeadingLine(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 105) return false;
  if (MATH_SIGNAL_REGEX.test(trimmed)) return false;

  if (HEADING_REGEX.test(trimmed)) return true;

  // Mục đánh số ngắn (VD: "1. Định nghĩa hàm số:" hoặc "2. Hàm số đơn điệu") — không nhầm với câu dài
  if (NUMBERED_HEADING_REGEX.test(trimmed) && trimmed.length <= 68 && !/[.,;]$/.test(trimmed)) {
    return true;
  }

  // Dòng ngắn viết HOA toàn bộ (tiêu đề chương/mục)
  if (
    trimmed.length >= 4 &&
    trimmed.length <= 85 &&
    trimmed === trimmed.toUpperCase() &&
    /[A-ZÀ-Ỹ]/.test(trimmed) &&
    !/[.,;]$/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

/**
 * Thuật toán lọc nhiễu & ghép dòng thông minh (Smart PDF & Math Reflow):
 * 1. Lọc bỏ số trang đứng lẻ, running header (VD: "6Chương 1..."), dòng toàn dấu chấm.
 * 2. Không ngắt dòng giữa câu ngay cả khi PDF cũ chèn dòng trống giữa hai nửa của một câu.
 * 3. Giữ nguyên tách đoạn cho tiêu đề, danh sách gạch đầu dòng, công thức Toán học độc lập.
 */
function reflowDocumentText(rawText) {
  const rawLines = (rawText || '').replace(/\r\n/g, '\n').split('\n');
  const cleanedLines = [];

  for (let i = 0; i < rawLines.length; i++) {
    let line = rawLines[i]
      .replace(/[ \t]+/g, ' ')
      .trim();

    if (!line) {
      cleanedLines.push('');
      continue;
    }

    if (STANDALONE_PAGE_NUM_REGEX.test(line) || RUNNING_HEADER_REGEX.test(line)) {
      continue;
    }

    // Chuẩn hóa khoảng trắng quanh dấu câu
    line = line
      .replace(/\s+([,.;:?!])/g, '$1')
      .replace(/([(\[“])\s+/g, '$1')
      .replace(/\s+([)\]”])/g, '$1')
      .replace(/([,;:])([A-Za-zÀ-Ỹà-ỹ])/g, '$1 $2')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (!line || STANDALONE_PAGE_NUM_REGEX.test(line)) continue;
    cleanedLines.push(line);
  }

  const blocks = [];
  let currentParagraph = '';
  let sawBlankLine = false;
  let lastLineLen = 0;
  const lens = cleanedLines.filter(Boolean).map((l) => l.length).sort((a, b) => a - b);
  const maxLineLen = lens.length ? lens[Math.floor(lens.length * 0.9)] : 0;

  const flushParagraph = () => {
    if (currentParagraph.trim()) {
      // Bỏ dấu chấm thừa đơn lẻ ở cuối tiêu đề hoặc cuối dấu chấm phẩy
      const finalBlock = currentParagraph
        .trim()
        .replace(/([;:?!])\s*\.$/, '$1')
        .replace(/\.{2}$/, '.');
      blocks.push(finalBlock);
      currentParagraph = '';
    }
  };

  for (let i = 0; i < cleanedLines.length; i++) {
    const line = cleanedLines[i];

    if (!line) {
      sawBlankLine = true;
      continue;
    }

    const prevLineLen = lastLineLen;
    lastLineLen = line.length;

    if (MARKED_HEADING_REGEX.test(line)) {
      flushParagraph();
      blocks.push(line);
      sawBlankLine = false;
      continue;
    }

    if (isHeadingLine(line)) {
      flushParagraph();
      blocks.push(line);
      sawBlankLine = false;
      continue;
    }

    if (LIST_ITEM_REGEX.test(line)) {
      flushParagraph();
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    // Các mục cấu trúc bài toán luôn mở đầu một đoạn mới
    if (/^(?:Bài tập\s+\d|Lời giải\.|Ví dụ\s+\d|Chứng minh\.|Định lý\b|Định nghĩa\b|Nhận xét\b|Hệ quả\b|Chú ý\b)/.test(line)) {
      flushParagraph();
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    if (!currentParagraph) {
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    const endsSentence = /[.?!:…»”"]$/.test(currentParagraph);
    const startsContinuation = /^[a-zà-ỹ,(]/.test(line);
    const prevIsShortMath = currentParagraph.length <= 24 && /^[A-Z,\s]+$/.test(currentParagraph);

    // Nếu dòng trước là tập hợp ngắn (VD: "N, Z, Q, R") thì tách riêng
    if (prevIsShortMath) {
      flushParagraph();
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    // Mục đánh số "1. ..." luôn bắt đầu một dòng/mục mới
    if (NUMBERED_HEADING_REGEX.test(line)) {
      flushParagraph();
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    // Xử lý nối từ bị ngắt bằng dấu gạch ngang
    if (currentParagraph.endsWith('-')) {
      currentParagraph = `${currentParagraph.slice(0, -1)}${line}`;
      sawBlankLine = false;
      continue;
    }

    // Nếu câu trước CHƯA kết thúc (không có dấu . ? ! :) HOẶC dòng sau bắt đầu bằng chữ thường
    // -> ghép liền vào cùng đoạn, kể cả khi file PDF gốc có dòng trống xen giữa!
    if (!endsSentence || startsContinuation) {
      currentParagraph = `${currentParagraph} ${line}`;
      sawBlankLine = false;
      continue;
    }

    // Nếu đã kết thúc câu và trước đó có dòng trống -> tách đoạn mới
    if (sawBlankLine) {
      flushParagraph();
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    // Dòng trước ngắn hơn hẳn các dòng khác + kết thúc câu + dòng mới viết hoa => kết thúc đoạn
    if (prevLineLen > 0 && prevLineLen < maxLineLen * 0.6 && /^[A-ZÀ-Ỹ]/.test(line)) {
      flushParagraph();
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    // Nếu câu trước đã kết thúc câu nhưng không có dòng trống và câu ngắn/mục đánh số
    if (NUMBERED_HEADING_REGEX.test(line)) {
      flushParagraph();
      currentParagraph = line;
      sawBlankLine = false;
      continue;
    }

    // Văn xuôi bình thường nối tiếp trong cùng đoạn
    currentParagraph = `${currentParagraph} ${line}`;
    sawBlankLine = false;
  }

  flushParagraph();
  return blocks.join('\n\n');
}

function cleanExtractedText(text) {
  let out = (text || '').replace(/\r\n/g, '\n');

  if (looksLikeLegacyEncoding(out)) {
    out = repairLegacyVietnamese(out);
  }

  out = out
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .normalize('NFC');

  out = fixBrokenVietnameseSpaces(out);
  out = normalizeMathAndSymbols(out);

  return fixVietnameseCapitalization(reflowDocumentText(out));
}

function splitIntoVirtualPages(text) {
  const cleaned = cleanExtractedText(text);
  if (!cleaned) return [];

  const pages = [];
  let cursor = 0;
  let pageNumber = 1;

  while (cursor < cleaned.length) {
    let end = Math.min(cursor + CHARS_PER_VIRTUAL_PAGE, cleaned.length);
    if (end < cleaned.length) {
      const lastNewline = cleaned.lastIndexOf('\n\n', end);
      if (lastNewline > cursor + CHARS_PER_VIRTUAL_PAGE * 0.55) {
        end = lastNewline;
      }
    }
    const slice = cleaned.slice(cursor, end).trim();
    if (slice) {
      pages.push({ pageNumber, content: slice });
      pageNumber += 1;
    }
    cursor = end;
  }

  return pages;
}
async function extractFromPdf(buffer) {
  const layoutPages = await extractPdfLayoutPages(buffer);
  return layoutPages.map((p) => {
    const cleaned = cleanExtractedText(p.rawText);
    return {
      pageNo: p.pageNo,
      pageNumber: p.pageNo,
      content: cleaned,
      markdown: cleaned,
      source: 'extract',
      needsAiOcr: p.needsAiOcr || !cleaned,
      reasons: p.reasons || [],
    };
  });
}

async function extractFromDocx(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return splitIntoVirtualPages(result.value);
}

function extractFromMarkdown(buffer) {
  const raw = buffer.toString('utf8');
  return splitIntoVirtualPages(raw);
}

async function extractPages(buffer, ext) {
  const normalized = (ext || '').toLowerCase().replace(/^\./, '');
  switch (normalized) {
    case 'pdf':
      return extractFromPdf(buffer);
    case 'docx':
      return extractFromDocx(buffer);
    case 'md':
    case 'markdown':
    case 'txt':
      return extractFromMarkdown(buffer);
    default:
      throw new BadRequestError(`Unsupported file type: .${normalized}`);
  }
}

module.exports = {
  extractPages,
  cleanExtractedText,
  reflowDocumentText,
};
