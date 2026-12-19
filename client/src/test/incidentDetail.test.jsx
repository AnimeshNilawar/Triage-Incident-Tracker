import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import IncidentDetailPage from '../pages/IncidentDetailPage';
import * as authApi from '../api/auth';
import * as incidentsApi from '../api/incidents';
import * as teamsApi from '../api/teams';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/teams', () => ({ getTeam: vi.fn() }));
vi.mock('../api/incidents', () => ({
  getIncident: vi.fn(),
  updateIncident: vi.fn(),
  deleteIncident: vi.fn(),
}));
vi.mock('../components/LazyMarkdown', () => ({ MarkdownEditor: () => null, MarkdownView: ({ source }) => <div>{source}</div> }));

const platform = { _id: 'team-platform', name: 'Platform' };
const rahul = { _id: 'u2', name: 'Rahul', email: 'rahul@example.com' };
const meera = { _id: 'u3', name: 'Meera', email: 'meera@example.com' };
const incident = {
  _id: 'inc-1',
  title: 'Database failover',
  description: 'Primary is down',
  severity: 'high',
  status: 'open',
  service: 'postgres',
  team: platform,
  assignees: [rahul, meera],
  createdBy: rahul,
  currentVersion: 2,
};

async function openAs(role) {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Priya', email: 'priya@example.com', globalRole: 'member' },
    memberships: [{ team: platform, role }],
  });
  teamsApi.getTeam.mockResolvedValue({
    team: platform,
    members: [rahul, meera].map((user) => ({ _id: `m-${user._id}`, role: 'sde', user })),
  });
  incidentsApi.getIncident.mockResolvedValue(incident);
  renderWithProviders(<IncidentDetailPage />, { path: '/incidents/inc-1', signedIn: true });
  await screen.findByRole('heading', { name: 'Database failover' });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('IncidentDetailPage assignees', () => {
  it('shows every assignee, without a way to change them for an SDE', async () => {
    await openAs('sde');
    expect(screen.getByText('rahul@example.com')).toBeInTheDocument();
    expect(screen.getByText('meera@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change assignees' })).not.toBeInTheDocument();
  });

  it('lets a Team Lead remove one person and save the rest', async () => {
    incidentsApi.updateIncident.mockResolvedValue({ ...incident, assignees: [meera] });
    await openAs('team_lead');
    await userEvent.click(screen.getByRole('button', { name: 'Change assignees' }));
    expect(screen.getByRole('button', { name: 'Save assignees' })).toBeDisabled();

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Rahul' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save assignees' }));

    expect(incidentsApi.updateIncident).toHaveBeenCalledWith('inc-1', {
      assigneeEmails: ['meera@example.com'],
    });
    expect(await screen.findByText('Assigned to Meera')).toBeInTheDocument();
    expect(screen.queryByText('rahul@example.com')).not.toBeInTheDocument();
  });

  it('can clear everyone', async () => {
    incidentsApi.updateIncident.mockResolvedValue({ ...incident, assignees: [] });
    await openAs('team_lead');
    await userEvent.click(screen.getByRole('button', { name: 'Change assignees' }));

    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save assignees' }));

    expect(incidentsApi.updateIncident).toHaveBeenCalledWith('inc-1', { assigneeEmails: [] });
    expect(await screen.findByText('Incident unassigned')).toBeInTheDocument();
    expect(screen.getByText('Nobody is assigned yet.')).toBeInTheDocument();
  });

  it('forgets the picks when cancelled', async () => {
    await openAs('team_lead');
    await userEvent.click(screen.getByRole('button', { name: 'Change assignees' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Rahul' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('rahul@example.com')).toBeInTheDocument();
    expect(incidentsApi.updateIncident).not.toHaveBeenCalled();
  });
});
