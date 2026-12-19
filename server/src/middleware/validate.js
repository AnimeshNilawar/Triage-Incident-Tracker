const { BadRequestError } = require('../utils/AppError');

// validate({ params, query, body }) checks each part against its zod schema.
// Parsed (trimmed, defaulted) values replace the raw ones; failures become a
// 400 with one { field, message } entry per problem.
const validate = (schemas) => (req, res, next) => {
  const errors = [];

  for (const part of ['params', 'query', 'body']) {
    const schema = schemas[part];
    if (!schema) continue;

    const result = schema.safeParse(req[part] ?? {});
    if (result.success) {
      req[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        errors.push({ field: issue.path.join('.') || part, message: issue.message });
      }
    }
  }

  if (errors.length > 0) {
    return next(new BadRequestError('Validation failed', errors));
  }
  return next();
};

module.exports = validate;
