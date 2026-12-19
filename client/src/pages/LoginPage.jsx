import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Brand from '../components/Brand';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import useAuthForm from '../hooks/useAuthForm';
import { validateLogin } from '../utils/formErrors';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = location.state?.from?.pathname || '/dashboard';

  const { values, fieldErrors, formError, submitting, handleChange, handleSubmit } = useAuthForm(
    { email: '', password: '' },
    validateLogin,
    async (credentials) => {
      await login(credentials);
      navigate(destination, { replace: true });
    }
  );

  if (user) {
    return <Navigate to={destination} replace />;
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <Brand />
        <h1>Log in</h1>
        {formError && (
          <div className="form-error" role="alert">
            {formError}
          </div>
        )}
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
          autoComplete="current-password"
          value={values.password}
          onChange={handleChange}
          error={fieldErrors.password}
        />
        <button type="submit" className="btn btn-block" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
        <p className="auth-switch">
          No account yet? <Link to="/register">Create one</Link>
        </p>
      </form>
    </div>
  );
}
