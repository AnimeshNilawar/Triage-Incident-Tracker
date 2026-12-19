const mongoose = require('mongoose');
const { AppError } = require('../utils/AppError');
const env = require('../config/env');

// The single place where failures become HTTP responses, always as
// { success: false, message, errors? }.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Something went wrong';
  let errors;

  if (err instanceof AppError) {
    status = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.code === 11000) {
    status = 409;
    message = 'A record with this value already exists';
    errors = Object.keys(err.keyValue || {}).map((field) => ({
      field,
      message: `This ${field} is already in use`,
    }));
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Invalid or expired token';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON in request body';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large';
  }

  if (status === 500 && !env.isTest) {
    console.error(err);
  }

  const body = { success: false, message };
  if (errors && errors.length > 0) body.errors = errors;
  res.status(status).json(body);
}

module.exports = errorHandler;
