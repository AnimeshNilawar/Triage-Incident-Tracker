import { Link, Navigate, useNavigate } from 'react-router-dom';
import Brand from '../components/Brand';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import useAuthForm from '../hooks/useAuthForm';
import { validateRegister } from '../utils/formErrors';

export default function RegisterPage() {
  const { user, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const { values, fieldErrors, formError, submitting, handleChange, handleSubmit } = useAuthForm(
    { name: '', email: '', password: '' },
    validateRegister,
    async (details) => {
      await register(details);
      toast.success('Account created. Welcome to Triage!');
      navigate('/dashboard', { replace: true });
    }
  );

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <Brand />
        <h1>Create an account</h1>
        {formError && (
          <div className="form-error" role="alert">
            {formError}
          </div>
        )}
        <FormField
          label="Name"
          name="name"
          autoComplete="name"
          value={values.name}
          onChange={handleChange}
          error={fieldErrors.name}
        />
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={handleChange}
          error={fieldErrors.email}
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={values.password}
          onChange={handleChange}
          error={fieldErrors.password}
        />
        <button type="submit" className="btn btn-block" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </div>
  );
}
