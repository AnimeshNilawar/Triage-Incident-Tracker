import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import ProtectedRoute from '../components/ProtectedRoute';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  fetchMe: vi.fn(),
}));

const profile = {
  user: { _id: 'u1', name: 'Priya', email: 'priya@example.com', globalRole: 'member' },
  memberships: [],
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('LoginPage', () => {
  it('shows inline errors for empty fields without calling the API', async () => {
    renderWithProviders(<LoginPage />, { path: '/login-form' });

    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('shows the server message when the credentials are wrong', async () => {
    authApi.login.mockRejectedValue(new ApiError(401, 'Invalid email or password'));
    renderWithProviders(<LoginPage />, { path: '/login-form' });

    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('logs in and goes to the dashboard', async () => {
    authApi.login.mockResolvedValue({ token: 'jwt-token', user: profile.user });
    authApi.fetchMe.mockResolvedValue(profile);
    renderWithProviders(<LoginPage />, { path: '/login-form' });

    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(localStorage.getItem('triage.token')).toBe('jwt-token');
  });
});

describe('RegisterPage', () => {
  it('shows server field errors next to the right input', async () => {
    authApi.register.mockRejectedValue(
      new ApiError(409, 'Email is already registered', [
        { field: 'email', message: 'Email is already registered' },
      ])
    );
    renderWithProviders(<RegisterPage />, { path: '/register' });

    await userEvent.type(screen.getByLabelText('Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    const email = screen.getByLabelText('Email');
    expect(await screen.findByText('Email is already registered')).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
  });

  it('checks password length before sending', async () => {
    renderWithProviders(<RegisterPage />, { path: '/register' });

    await userEvent.type(screen.getByLabelText('Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();
  });
});

describe('ProtectedRoute', () => {
  it('sends a signed-out user to the login page', () => {
    renderWithProviders(
      <ProtectedRoute>
        <div>Secret page</div>
      </ProtectedRoute>,
      { path: '/secret' }
    );

    expect(screen.getByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Secret page')).not.toBeInTheDocument();
  });

  it('shows the page once the stored session is confirmed', async () => {
    localStorage.setItem('triage.token', 'jwt-token');
    authApi.fetchMe.mockResolvedValue(profile);
    renderWithProviders(
      <ProtectedRoute>
        <div>Secret page</div>
      </ProtectedRoute>,
      { path: '/secret' }
    );

    expect(await screen.findByText('Secret page')).toBeInTheDocument();
  });
});
