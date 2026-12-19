import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import AdminPage from '../pages/AdminPage';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';
import * as usersApi from '../api/users';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/users', () => ({
  listUsers: vi.fn(),
  changeGlobalRole: vi.fn(),
  changeUserStatus: vi.fn(),
}));

const asha = { _id: 'u1', name: 'Asha', email: 'asha@example.com', globalRole: 'admin', isActive: true };
const rahul = { _id: 'u2', name: 'Rahul', email: 'rahul@example.com', globalRole: 'member', isActive: true };

function openAs(globalRole) {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({ user: { ...asha, globalRole }, memberships: [] });
  usersApi.listUsers.mockResolvedValue({ items: [asha, rahul], total: 2, page: 1, limit: 20 });
  renderWithProviders(<AdminPage />, { path: '/admin', signedIn: true });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('AdminPage', () => {
  it('lists users, without controls on your own row', async () => {
    openAs('admin');
    const own = (await screen.findByText('asha@example.com')).closest('tr');
    expect(within(own).getByText('You')).toBeInTheDocument();
    expect(within(own).queryByRole('button')).not.toBeInTheDocument();
    expect(within(own).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('changes a role and deactivates an account after confirming', async () => {
    usersApi.changeGlobalRole.mockResolvedValue({ ...rahul, globalRole: 'admin' });
    usersApi.changeUserStatus.mockResolvedValue({ ...rahul, isActive: false });
    openAs('admin');

    await userEvent.selectOptions(await screen.findByLabelText('Global role for Rahul'), 'admin');
    expect(usersApi.changeGlobalRole).toHaveBeenCalledWith('u2', 'admin');
    expect(await screen.findByText('Rahul is now an admin')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Deactivate Rahul' }));
    expect(usersApi.changeUserStatus).toHaveBeenCalledWith('u2', false);
    expect(await screen.findByRole('button', { name: 'Reactivate Rahul' })).toBeInTheDocument();
  });

  it('does nothing when the confirmation is declined, and shows refusals', async () => {
    window.confirm.mockReturnValue(false);
    openAs('admin');
    const deactivate = await screen.findByRole('button', { name: 'Deactivate Rahul' });
    await userEvent.click(deactivate);
    expect(usersApi.changeUserStatus).not.toHaveBeenCalled();

    window.confirm.mockReturnValue(true);
    usersApi.changeUserStatus.mockRejectedValue(new ApiError(403, 'Only admins can manage users'));
    await userEvent.click(deactivate);
    expect(await screen.findByText('Only admins can manage users')).toBeInTheDocument();
    expect(deactivate).toBeEnabled();
  });

  it('is not shown to anyone else', async () => {
    openAs('member');
    expect(await screen.findByText(/not found/i)).toBeInTheDocument();
    expect(usersApi.listUsers).not.toHaveBeenCalled();
  });
});
