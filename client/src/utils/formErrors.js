// Turns the API's errors array ([{ field, message }]) into { field: message },
// keeping the first message for each field.
export function toFieldErrors(errors = []) {
  return errors.reduce((acc, { field, message }) => {
    if (field && !acc[field]) acc[field] = message;
    return acc;
  }, {});
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Quick checks before a request is sent. The server validates again and its
// messages win when they differ.
export function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = 'Email is required';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Email must be valid';
  if (!password) errors.password = 'Password is required';
  return errors;
}

export function validateRegister({ name, email, password }) {
  const errors = validateLogin({ email, password });
  if (name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (password && password.length < 8) errors.password = 'Password must be at least 8 characters';
  return errors;
}
