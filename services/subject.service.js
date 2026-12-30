const SubjectModel = require('../models/subject.model');
const DocumentModel = require('../models/document.model');
const { NotFoundError } = require('../core/response/error-response');
// const ROLES = require('../core/constants/roles');
// const { ForbiddenError } = require('../core/response/error-response');

const SubjectService = {
  async create({ userId, name, icon, colorTheme, color_theme, theme, status }) {
    return SubjectModel.create({
      userId,
      name,
      icon,
      colorTheme: colorTheme || color_theme || theme,
      status,
    });
  },

  async listAll({ status, userId = null } = {}) {
    return SubjectModel.findAll({ status, userId });
  },

  async listForUser(userId) {
    return SubjectModel.findByUserId(userId);
  },

  async getOwnedSubject(subjectId, user) {
    const subject = await SubjectModel.findById(subjectId);
    if (!subject) {
      throw new NotFoundError('Subject not found');
    }
    if (user && subject.user_id && Number(subject.user_id) !== Number(user.id)) {
      throw new NotFoundError('Subject not found');
    }
    return subject;
  },

  async update(subjectId, user, payload) {
    await this.getOwnedSubject(subjectId, user);
    return SubjectModel.update(subjectId, payload);
  },

  async markStudied(subjectId, user) {
    await this.getOwnedSubject(subjectId, user);
    return SubjectModel.touchLastStudied(subjectId);
  },

  async resolveContinueStudyTarget(subjectId, user) {
    const subject = await this.getOwnedSubject(subjectId, user);
    await SubjectModel.touchLastStudied(subject.id);

    const docs = await DocumentModel.findAll({
      userId: user?.id || null,
      subjectId: subject.id,
    });

    const lastDocId = subject.last_document_id ? Number(subject.last_document_id) : null;
    const lastPage = Math.max(1, Number(subject.last_page) || 1);

    // 1. Môn chưa có tài liệu → trang tài liệu, hiện nút "Tải tài liệu lên"
    if (docs.length === 0) {
      return {
        caseCode: 'NO_DOCUMENTS',
        subjectId: subject.id,
        documentId: null,
        page: 1,
        documentCount: 0,
        url: `/documents?subjectId=${subject.id}&empty=1`,
      };
    }

    // 2. Có last_document_id và tài liệu còn tồn tại → mở trang đọc tại last_page (mặc định trang 1)
    if (lastDocId) {
      const matched = docs.find((d) => Number(d.id) === lastDocId);
      if (matched) {
        return {
          caseCode: 'RESUME_LAST_DOCUMENT',
          subjectId: subject.id,
          documentId: matched.id,
          page: lastPage,
          documentCount: docs.length,
          url: `/documents/${matched.id}/read?page=${lastPage}`,
        };
      }

      // 3. Có last_document_id nhưng tài liệu đã bị xóa → danh sách tài liệu của môn
      return {
        caseCode: 'LAST_DOCUMENT_DELETED',
        subjectId: subject.id,
        documentId: null,
        page: 1,
        documentCount: docs.length,
        url: `/documents?subjectId=${subject.id}`,
      };
    }

    // 4. Chưa mở tài liệu nào, môn có đúng 1 tài liệu → mở tài liệu đó
    if (docs.length === 1) {
      return {
        caseCode: 'OPEN_SINGLE_DOCUMENT',
        subjectId: subject.id,
        documentId: docs[0].id,
        page: 1,
        documentCount: 1,
        url: `/documents/${docs[0].id}/read?page=1`,
      };
    }

    // 5. Chưa mở tài liệu nào, môn có nhiều tài liệu → danh sách tài liệu của môn
    return {
      caseCode: 'LIST_MULTIPLE_DOCUMENTS',
      subjectId: subject.id,
      documentId: null,
      page: 1,
      documentCount: docs.length,
      url: `/documents?subjectId=${subject.id}`,
    };
  },

  async remove(subjectId, user) {
    await this.getOwnedSubject(subjectId, user);
    return SubjectModel.delete(subjectId);
  },
};

module.exports = SubjectService;
