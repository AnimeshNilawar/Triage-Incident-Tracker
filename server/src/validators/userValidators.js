const { z } = require('zod');

const listUsersQuery = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const roleBody = z.object({
  globalRole: z.enum(['admin', 'member'], {
    errorMap: () => ({ message: 'Global role must be admin or member' }),
  }),
});
const statusBody = z.object({
  isActive: z.boolean({ required_error: 'isActive is required', invalid_type_error: 'isActive must be true or false' }),
});

module.exports = { listUsersQuery, roleBody, statusBody };
