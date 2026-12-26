const HTTP_STATUS = require('../constants/httpStatus');

class ApiResponse {
  constructor({ statusCode = HTTP_STATUS.OK, message = 'Success', data = null, meta = null }) {
    this.success = true;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
    if (meta !== null) {
      this.meta = meta;
    }
  }

  send(res) {
    return res.status(this.statusCode).json(this);
  }
}

const sendSuccess = (res, options = {}) => new ApiResponse(options).send(res);

module.exports = {
  ApiResponse,
  sendSuccess,
};
