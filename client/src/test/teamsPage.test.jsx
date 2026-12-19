import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import TeamsPage from '../pages/TeamsPage';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';
import * as teamsApi from '../api/teams';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/teams', () => ({ listTeams: vi.fn(), createTeam: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Animesh', email: 'admin@triage.com', globalRole: 'admin' },
    memberships: [],
  });
  teamsApi.listTeams.mockResolvedValue([]);
});

async function openNewTeamForm() {
  renderWithProviders(<TeamsPage />, { path: '/teams' });
  await userEvent.click(await screen.findByRole('button', { name: 'New team' }));
}

describe('TeamsPage new team form', () => {
  it('creates a team with the Team Lead’s email', async () => {
    teamsApi.createTeam.mockResolvedValue({ _id: 't1', name: 'Payments' });
    await openNewTeamForm();

    await userEvent.type(screen.getByLabelText('Name'), 'Payments');
    await userEvent.type(screen.getByLabelText('First Team Lead’s email'), 'arpit@triage.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create team' }));

    expect(teamsApi.createTeam).toHaveBeenCalledWith({
      name: 'Payments',
      description: '',
      teamLeadEmail: 'arpit@triage.com',
    });
    expect(await screen.findByText('Team Payments created')).toBeInTheDocument();
  });

  it('shows an unknown email under the Team Lead field', async () => {
    teamsApi.createTeam.mockRejectedValue(
      new ApiError(422, 'No active account uses this email', [
        { field: 'teamLeadEmail', message: 'No active account uses this email' },
      ])
    );
    await openNewTeamForm();

    await userEvent.type(screen.getByLabelText('Name'), 'Payments');
    await userEvent.type(screen.getByLabelText('First Team Lead’s email'), 'nobody@triage.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create team' }));

    expect(await screen.findByText('No active account uses this email')).toBeInTheDocument();
    expect(screen.getByLabelText('First Team Lead’s email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('asks for the email before sending', async () => {
    await openNewTeamForm();

    await userEvent.type(screen.getByLabelText('Name'), 'Payments');
    await userEvent.click(screen.getByRole('button', { name: 'Create team' }));

    expect(screen.getByText('Enter the email of the team’s first Team Lead')).toBeInTheDocument();
    expect(teamsApi.createTeam).not.toHaveBeenCalled();
  });
});
