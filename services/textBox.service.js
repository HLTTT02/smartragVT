const TextBoxModel = require('../models/textBox.model');
const DocumentModel = require('../models/document.model');
const { NotFoundError } = require('../core/response/error-response');

const TextBoxService = {
  async listByDocument(documentId) {
    const doc = await DocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Document not found');
    const items = await TextBoxModel.findByDocumentId(documentId);
    return { total: items.length, items };
  },

  async create(documentId, payload) {
    const doc = await DocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Document not found');
    return TextBoxModel.create({
      documentId: Number(documentId),
      page: payload.page,
      content: payload.content,
      color: payload.color,
      fontSize: payload.font_size,
      bold: payload.bold,
      x: payload.x,
      y: payload.y,
      width: payload.width,
      height: payload.height,
    });
  },

  async update(documentId, textId, payload) {
    const existing = await TextBoxModel.findById(textId);
    if (!existing || Number(existing.document_id) !== Number(documentId)) {
      throw new NotFoundError('Text box not found');
    }
    return TextBoxModel.update(textId, {
      page: payload.page,
      content: payload.content,
      color: payload.color,
      fontSize: payload.font_size,
      bold: payload.bold,
      x: payload.x,
      y: payload.y,
      width: payload.width,
      height: payload.height,
    });
  },

  async remove(documentId, textId) {
    const existing = await TextBoxModel.findById(textId);
    if (!existing || Number(existing.document_id) !== Number(documentId)) {
      throw new NotFoundError('Text box not found');
    }
    return TextBoxModel.delete(textId);
  },
};

module.exports = TextBoxService;
