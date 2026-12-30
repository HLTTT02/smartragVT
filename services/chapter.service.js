const ChapterModel = require('../models/chapter.model');
const SubjectService = require('./subject.service');
const { NotFoundError } = require('../core/response/error-response');

const ChapterService = {
  async create({ subjectId, orderIndex, title, summaryNote, isCompleted }, user = null) {
    await SubjectService.getOwnedSubject(subjectId, user);
    return ChapterModel.create({ subjectId, orderIndex, title, summaryNote, isCompleted });
  },

  async listBySubject(subjectId, user = null) {
    await SubjectService.getOwnedSubject(subjectId, user);
    return ChapterModel.findBySubjectId(subjectId);
  },

  async update(chapterId, payload, user = null) {
    const existing = await ChapterModel.findById(chapterId);
    if (!existing) {
      throw new NotFoundError('Chapter not found');
    }
    await SubjectService.getOwnedSubject(existing.subject_id, user);
    return ChapterModel.update(chapterId, payload);
  },

  async remove(chapterId, user = null) {
    const existing = await ChapterModel.findById(chapterId);
    if (!existing) {
      throw new NotFoundError('Chapter not found');
    }
    await SubjectService.getOwnedSubject(existing.subject_id, user);
    return ChapterModel.delete(chapterId);
  },
};

module.exports = ChapterService;
