require('dotenv').config();

const DEFAULT_DEV_JWT_SECRET = 'smartrag-dev-secret-change-in-prod';

const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  env: process.env.NODE_ENV || 'development',

  db: {
    connectionString: process.env.DATABASE_URL || null,
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    database: process.env.DB_NAME || 'smartrag',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  },

  jwt: {
    secret: process.env.JWT_SECRET || DEFAULT_DEV_JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },

  ai: {
    provider: (process.env.AI_PROVIDER || 'gemini').toLowerCase(),
    embeddingDim: parseInt(process.env.EMBEDDING_DIM, 10) || 768,
    gemini: {
      apiKey: process.env.GEMINI_API_KEY || '',
      chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
      pdfModel: process.env.GEMINI_PDF_MODEL || 'gemini-3.5-flash-lite',
      embedModel: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001',
      useGeminiPdf: process.env.USE_GEMINI_PDF !== 'false',
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      chatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
      embedModel: process.env.OPENAI_EMBED_MODEL || 'text-embedding-3-small',
    },
  },

  upload: {
    maxFileSizeBytes: (parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 20) * 1024 * 1024,
  },

  mail: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT, 10) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'SmartRag <no-reply@smartrag.local>',
  },
};

function assertSafeJwtSecret(options = { exitOnFailure: true }) {
  const nodeEnv = String(process.env.NODE_ENV || 'development').toLowerCase();
  const rawSecret = String(process.env.JWT_SECRET || '').trim();
  if (nodeEnv === 'production' && (!rawSecret || rawSecret === DEFAULT_DEV_JWT_SECRET)) {
    const msg =
      '[FATAL] JWT_SECRET chưa được cấu hình an toàn cho NODE_ENV=production. Hãy đặt JWT_SECRET đủ mạnh trước khi khởi động.';
    console.error(msg);
    if (options.exitOnFailure !== false) {
      process.exit(1);
    }
    throw new Error(msg);
  }
}

config.assertSafeJwtSecret = assertSafeJwtSecret;

module.exports = config;
