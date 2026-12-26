const { ErrorResponse } = require('../core/response/error-response');
const HTTP_STATUS = require('../core/constants/httpStatus');
const config = require('../config');

function errorHandler(err, req, res, next) {
  let error = err;

  if (err.name === 'MulterError') {
    error = new ErrorResponse(err.message, HTTP_STATUS.BAD_REQUEST);
  } else if (!(err instanceof ErrorResponse)) {
    const statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
    const message =
      config.env === 'production' && statusCode === HTTP_STATUS.INTERNAL_SERVER_ERROR
        ? 'Internal Server Error'
        : err.message || 'Internal Server Error';
    error = new ErrorResponse(message, statusCode);
  }

  if (config.env !== 'production') {
    console.error(`[Error ${error.statusCode}]`, err);
  }

  if (req.originalUrl.startsWith('/api')) {
    return res.status(error.statusCode).json(error.toJSON());
  }

  // Tạm comment phần render view client/error để test FE khi chưa có file error.pug
  // if (error.statusCode === HTTP_STATUS.UNAUTHORIZED) {
  //   return res.redirect('/login');
  // }
  //
  // return res.status(error.statusCode).render('client/error', {
  //   title: `Error ${error.statusCode}`,
  //   statusCode: error.statusCode,
  //   message: error.message,
  // });

  return res.status(error.statusCode).json(error.toJSON());
}

module.exports = errorHandler;
