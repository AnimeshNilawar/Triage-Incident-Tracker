// Errors the API raises on purpose. The error handler turns them into
// { success: false, message, errors } with their own status code.
class AppError extends Error {
  constructor(statusCode, message, errors) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad request', errors) {
    super(400, message, errors);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, message);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to do this') {
    super(403, message);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(404, message);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflict', errors) {
    super(409, message, errors);
  }
}

class UnprocessableError extends AppError {
  constructor(message = 'This action is not allowed', errors) {
    super(422, message, errors);
  }
}

module.exports = {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  UnprocessableError,
};
