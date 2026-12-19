const { z } = require('zod');

const email = z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Email must be valid');

const registerBody = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email,
  // bcrypt only uses the first 72 bytes of a password, and emoji or non-Latin
  // characters take several bytes each, so the limit is checked in bytes.
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long'),
});

const loginBody = z.object({
  email,
  password: z.string({ required_error: 'Password is required' }).min(1, 'Password is required'),
});

module.exports = { registerBody, loginBody };
