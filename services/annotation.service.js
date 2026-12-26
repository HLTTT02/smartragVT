const AnnotationModel = require('../models/annotation.model');
const DocumentModel = require('../models/document.model');
const { NotFoundError, BadRequestError } = require('../core/response/error-response');

const AnnotationService = {
  async listByDocument(documentId) {
    const doc = await DocumentModel.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }
    return AnnotationModel.findByDocumentId(documentId);
  },

  async listNotesByDocument(documentId) {
    const doc = await DocumentModel.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }
    const items = await AnnotationModel.findNotesByDocumentId(documentId);
    return {
      total: items.length,
      items,
    };
  },

  async listHighlightsByDocument(documentId) {
    const doc = await DocumentModel.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }
    const items = await AnnotationModel.findHighlightsByDocumentId(documentId);
    const colors = [...new Set(items.map((item) => item.color_hex || '#FEF08A'))];
    return {
      total: items.length,
      colors,
      items,
    };
  },

  async create(documentId, payload) {
    const doc = await DocumentModel.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }

    if (payload.annotationType === 'HIGHLIGHT' && !(payload.selectedText || '').trim()) {
      throw new BadRequestError('selectedText is required for HIGHLIGHT');
    }
    if (payload.annotationType === 'NOTE' && !(payload.noteText || '').trim()) {
      throw new BadRequestError('noteText is required for NOTE');
    }

    return AnnotationModel.create({
      documentId: Number(documentId),
      ...payload,
    });
  },

  async update(annotationId, payload) {
    const existing = await AnnotationModel.findById(annotationId);
    if (!existing) {
      throw new NotFoundError('Annotation not found');
    }
    return AnnotationModel.update(annotationId, payload);
  },

  async remove(annotationId) {
    const existing = await AnnotationModel.findById(annotationId);
    if (!existing) {
      throw new NotFoundError('Annotation not found');
    }
    return AnnotationModel.delete(annotationId);
  },
};

module.exports = AnnotationService;
