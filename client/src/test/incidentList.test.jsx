import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import IncidentsPage from '../pages/IncidentsPage';
import * as authApi from '../api/auth';
import * as incidentsApi from '../api/incidents';
import * as teamsApi from '../api/teams';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/teams', () => ({ listTeams: vi.fn() }));
vi.mock('../api/incidents', () => ({ listIncidents: vi.fn() }));

const platform = { _id: 'team-platform', name: 'Platform' };

const incidents = [
  {
    _id: 'i1',
    title: 'Database failover',
    severity: 'critical',
    status: 'investigating',
    service: 'postgres',
    team: platform,
    assignees: [
      { _id: 'u2', name: 'Rahul', email: 'rahul@example.com' },
      { _id: 'u3', name: 'Meera', email: 'meera@example.com' },
    ],
    createdAt: '2026-12-18T10:00:00.000Z',
  },
  {
    _id: 'i2',
    title: 'Slow dashboard',
    severity: 'low',
    status: 'open',
    service: 'web',
    team: platform,
    assignees: [],
    createdAt: '2026-12-17T09:00:00.000Z',
  },
];

function openListAs(role, result) {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Priya', email: 'priya@example.com', globalRole: 'member' },
    memberships: [{ team: platform, role }],
  });
  teamsApi.listTeams.mockResolvedValue([{ ...platform, myRole: role }]);
  incidentsApi.listIncidents.mockResolvedValue(result);
  renderWithProviders(<IncidentsPage />, { path: '/incidents', signedIn: true });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('IncidentsPage', () => {
  it('renders the incidents from the API with their badges', async () => {
    openListAs('sde', { items: incidents, total: 2, page: 1, limit: 20 });

    const row = (await screen.findByRole('link', { name: 'Database failover' })).closest('tr');
    expect(within(row).getByText('Critical')).toBeInTheDocument();
    expect(within(row).getByText('Investigating')).toBeInTheDocument();
    expect(within(row).getByText('Rahul, Meera')).toBeInTheDocument();

    const second = screen.getByRole('link', { name: 'Slow dashboard' }).closest('tr');
    expect(within(second).getByText('Unassigned')).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 1 · 2 incidents/)).toBeInTheDocument();
  });

  it('shows an empty state when nothing matches', async () => {
    openListAs('sde', { items: [], total: 0, page: 1, limit: 20 });
    expect(await screen.findByText('No incidents match these filters.')).toBeInTheDocument();
  });

  it('refetches with the chosen filter', async () => {
    openListAs('sde', { items: incidents, total: 2, page: 1, limit: 20 });
    await screen.findByRole('link', { name: 'Database failover' });

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'open');

    expect(incidentsApi.listIncidents).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'open', page: 1 })
    );
  });

  it('offers New incident to an SDE', async () => {
    openListAs('sde', { items: [], total: 0, page: 1, limit: 20 });
    expect(await screen.findByRole('link', { name: 'New incident' })).toBeInTheDocument();
  });

  it('hides New incident from a Viewer', async () => {
    openListAs('viewer', { items: [], total: 0, page: 1, limit: 20 });
    // The page only renders once the session (and so the role) has loaded.
    await screen.findByText('No incidents match these filters.');
    expect(screen.queryByRole('link', { name: 'New incident' })).not.toBeInTheDocument();
  });
});
