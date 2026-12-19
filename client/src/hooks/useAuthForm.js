import { useState } from 'react';
import { toFieldErrors } from '../utils/formErrors';

// Shared state for the login and register forms: values, inline field
// errors, a form-level error and the submitting flag.
export default function useAuthForm(initialValues, validator, submit) {
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const clientErrors = validator(values);
    setFieldErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      await submit(values);
    } catch (error) {
      const serverErrors = toFieldErrors(error.errors);
      setFieldErrors(serverErrors);
      if (Object.keys(serverErrors).length === 0) {
        setFormError(error.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return { values, fieldErrors, formError, submitting, handleChange, handleSubmit };
}
