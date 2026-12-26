// const AnalyticsService = require('../../services/analytics.service');
const asyncHandler = require('../../helpers/asyncHandler');

const AdminController = {
  dashboard: asyncHandler(async (req, res) => {
    // const overview = await AnalyticsService.getAdminOverview();
    const overview = {
      stats: {
        totalUsers: 2,
        totalSubjects: 2,
        totalDocuments: 3,
        indexedDocuments: 3,
      },
      users: [
        {
          full_name: 'Demo Student',
          email: 'student@smartrag.local',
          role: 'student',
          created_at: new Date(),
        },
        {
          full_name: 'System Admin',
          email: 'admin@smartrag.local',
          role: 'admin',
          created_at: new Date(),
        },
      ],
      documents: [
        {
          file_name: 'Chuong1_DSA.pdf',
          subject_name: 'Cấu trúc dữ liệu & Giải thuật',
          owner_name: 'Demo Student',
          status: 'indexed',
        },
      ],
    };
    return res.render('admin/dashboard', {
      title: 'Admin Dashboard - SmartRag (FE Preview)',
      ...overview,
    });
  }),
};

module.exports = AdminController;
