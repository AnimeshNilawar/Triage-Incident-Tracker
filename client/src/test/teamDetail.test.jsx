import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/client';
import { renderWithProviders } from './renderWithProviders';
import TeamDetailPage from '../pages/TeamDetailPage';
import * as authApi from '../api/auth';
import * as teamsApi from '../api/teams';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/teams', () => ({
  getTeam: vi.fn(),
  addMember: vi.fn(),
  changeMemberRole: vi.fn(),
  removeMember: vi.fn(),
}));
vi.mock('../api/users', () => ({ listUsers: vi.fn().mockResolvedValue({ items: [] }) }));

const team = { _id: 'team-platform', name: 'Platform', description: 'Core services' };
const person = (id, name) => ({ _id: id, name, email: `${id}@example.com` });
const members = [
  { _id: 'm1', role: 'manager', user: person('u-man', 'Maya'), joinedAt: '2026-12-01' },
  { _id: 'm2', role: 'team_lead', user: person('u1', 'Priya'), joinedAt: '2026-12-01' },
  { _id: 'm3', role: 'sde', user: person('u-sde', 'Rahul'), joinedAt: '2026-12-02' },
];

function openTeamAs({ globalRole = 'member', myRole }) {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Priya', email: 'u1@example.com', globalRole },
    memberships: myRole ? [{ team, role: myRole }] : [],
  });
  teamsApi.getTeam.mockResolvedValue({ team, members, myRole });
  renderWithProviders(<TeamDetailPage />, { path: '/teams/:id', initialEntries: ['/teams/team-platform'] });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TeamDetailPage', () => {
  it('gives a Team Lead member controls, but not over the Manager', async () => {
    openTeamAs({ myRole: 'team_lead' });

    expect(await screen.findByRole('button', { name: 'Add member' })).toBeInTheDocument();
    expect(screen.getByLabelText('Role for Rahul')).toBeInTheDocument();
    expect(screen.queryByLabelText('Role for Maya')).not.toBeInTheDocument();

    const roleOptions = within(screen.getByLabelText('Role for Rahul')).getByRole('option', { name: 'Manager' });
    expect(roleOptions).toBeDisabled();
  });

  it('adds a member by email and shows a missing account under the field', async () => {
    teamsApi.addMember.mockRejectedValueOnce(
      new ApiError(422, 'No active account uses this email', [
        { field: 'email', message: 'No active account uses this email' },
      ])
    );
    openTeamAs({ myRole: 'team_lead' });

    const emailInput = await screen.findByLabelText('Add a member by email');
    await userEvent.type(emailInput, 'nobody@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Add member' }));

    expect(teamsApi.addMember).toHaveBeenCalledWith('team-platform', {
      email: 'nobody@example.com',
      role: 'sde',
    });
    expect(await screen.findByText('No active account uses this email')).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows an SDE the member list read-only', async () => {
    openTeamAs({ myRole: 'sde' });

    expect(await screen.findByText('Rahul')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add member' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
  });

  it('lets an admin manage the Manager too', async () => {
    openTeamAs({ globalRole: 'admin', myRole: null });

    expect(await screen.findByLabelText('Role for Maya')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(3);
  });
});
