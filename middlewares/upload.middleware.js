const path = require('path');
const multer = require('multer');
const config = require('../config');
const { BadRequestError } = require('../core/response/error-response');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.md', '.markdown', '.txt']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.upload.maxFileSizeBytes,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new BadRequestError('Only PDF, DOCX, Markdown (.md), and TXT files are allowed'));
    }
    return cb(null, true);
  },
});

module.exports = upload;
