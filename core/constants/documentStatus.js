const DOCUMENT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  INDEXED: 'INDEXED',
  FAILED: 'FAILED',
});

const DOCUMENT_TYPES = Object.freeze({
  PDF: 'PDF',
  NOTE: 'NOTE',
  EXERCISE: 'EXERCISE',
});

module.exports = DOCUMENT_STATUS;
module.exports.DOCUMENT_STATUS = DOCUMENT_STATUS;
module.exports.DOCUMENT_TYPES = DOCUMENT_TYPES;
