// const SubjectService = require('../../services/subject.service');
const asyncHandler = require('../../helpers/asyncHandler');

const SubjectsController = {
  index: asyncHandler(async (req, res) => {
    // const subjects = await SubjectService.listForUser(req.user.id);
    return res.render('client/pages/subjects/index', {
      pageTitle: 'Môn học',
      activePage: 'subjects',
    });
  }),
};

module.exports = SubjectsController;
