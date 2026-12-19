import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import Layout from '../components/Layout';
import * as authApi from '../api/auth';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));

function openAs(role, globalRole = 'member') {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Priya Lead', email: 'p@example.com', globalRole },
    memberships: role ? [{ team: { _id: 't1', name: 'Platform' }, role }] : [],
  });
  renderWithProviders(<Layout />, { signedIn: true });
}

beforeEach(() => {
  vi.resetAllMocks();
  document.documentElement.dataset.theme = 'light';
});

describe('Layout', () => {
  it('shows only the links the role allows', async () => {
    openAs('viewer');
    expect(await screen.findByRole('link', { name: 'Incidents' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New incident' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('offers New incident to an SDE', async () => {
    openAs('sde');
    expect(await screen.findByRole('link', { name: 'New incident' })).toHaveAttribute('href', '/incidents/new');
  });

  it('offers an admin everything', async () => {
    openAs(null, 'admin');
    expect(await screen.findByRole('link', { name: 'New incident' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
  });

  it('switches the theme and remembers it', async () => {
    openAs('sde');
    await userEvent.click(await screen.findByRole('button', { name: 'Use the dark theme' }));
    expect(document.documentElement.dataset).toMatchObject({ theme: 'dark', colorMode: 'dark' });
    expect(localStorage.getItem('triage.theme')).toBe('dark');
    expect(screen.getByRole('button', { name: 'Use the light theme' })).toBeInTheDocument();
  });

  it('logs out', async () => {
    openAs('sde');
    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('Login page')).toBeInTheDocument();
  });
});
