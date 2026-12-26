const SubjectModel = require('../models/subject.model');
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

  async listAll({ status } = {}) {
    return SubjectModel.findAll({ status });
  },

  async listForUser(userId) {
    return SubjectModel.findByUserId(userId);
  },

  async getOwnedSubject(subjectId /* , user */) {
    const subject = await SubjectModel.findById(subjectId);
    if (!subject) {
      throw new NotFoundError('Subject not found');
    }
    // Mở lại khi bật cột user_id trong bảng subjects:
    // if (user && user.role !== ROLES.ADMIN && subject.user_id !== user.id) {
    //   throw new ForbiddenError('You do not have access to this subject');
    // }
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

  async remove(subjectId, user) {
    await this.getOwnedSubject(subjectId, user);
    return SubjectModel.delete(subjectId);
  },
};

module.exports = SubjectService;
