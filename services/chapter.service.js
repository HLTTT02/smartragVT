const ChapterModel = require('../models/chapter.model');
const SubjectService = require('./subject.service');
const { NotFoundError } = require('../core/response/error-response');

const ChapterService = {
  async create({ subjectId, orderIndex, title, summaryNote, isCompleted }) {
    await SubjectService.getOwnedSubject(subjectId);
    return ChapterModel.create({ subjectId, orderIndex, title, summaryNote, isCompleted });
  },

  async listBySubject(subjectId) {
    await SubjectService.getOwnedSubject(subjectId);
    return ChapterModel.findBySubjectId(subjectId);
  },

  async update(chapterId, payload) {
    const existing = await ChapterModel.findById(chapterId);
    if (!existing) {
      throw new NotFoundError('Chapter not found');
    }
    return ChapterModel.update(chapterId, payload);
  },

  async remove(chapterId) {
    const existing = await ChapterModel.findById(chapterId);
    if (!existing) {
      throw new NotFoundError('Chapter not found');
    }
    return ChapterModel.delete(chapterId);
  },
};

module.exports = ChapterService;
