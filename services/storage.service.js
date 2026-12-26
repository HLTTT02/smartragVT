const cloudinary = require('../config/cloudinary');
const { InternalServerError } = require('../core/response/error-response');

const StorageService = {
  uploadBuffer(buffer, { folder = 'smartrag/documents', fileName }) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'raw',
          public_id: `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        },
        (error, result) => {
          if (error) {
            return reject(new InternalServerError(`Cloudinary upload failed: ${error.message}`));
          }
          return resolve({
            url: result.secure_url,
            publicId: result.public_id,
          });
        }
      );
      stream.end(buffer);
    });
  },

  async deleteFile(publicId) {
    if (!publicId) return;
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'raw' });
    } catch (err) {
      console.error('Cloudinary delete warning:', err.message);
    }
  },
};

module.exports = StorageService;
