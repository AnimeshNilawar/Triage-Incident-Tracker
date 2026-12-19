import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import IncidentFormPage from '../pages/IncidentFormPage';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';
import * as incidentsApi from '../api/incidents';
import * as teamsApi from '../api/teams';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/teams', () => ({ listTeams: vi.fn(), getTeam: vi.fn() }));
vi.mock('../api/incidents', () => ({
  createIncident: vi.fn(),
  getIncident: vi.fn(),
  updateIncident: vi.fn(),
}));
// The real editor is heavy in jsdom; a labelled textarea stands in for it.
vi.mock('../components/LazyMarkdown', () => ({
  MarkdownEditor: ({ label, value, onChange, error }) => (
    <div>
      <label htmlFor="md">{label}</label>
      <textarea id="md" value={value} onChange={(e) => onChange(e.target.value)} />
      {error && <span>{error}</span>}
    </div>
  ),
  MarkdownView: ({ source }) => <div>{source}</div>,
}));

const platform = { _id: 'team-platform', name: 'Platform' };

function openNewFormAs(role) {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Priya', email: 'priya@example.com', globalRole: 'member' },
    memberships: [{ team: platform, role }],
  });
  teamsApi.listTeams.mockResolvedValue([{ ...platform, myRole: role, memberCount: 3 }]);
  teamsApi.getTeam.mockResolvedValue({
    team: platform,
    members: [
      {
        _id: 'm2',
        role: 'sde',
        user: { _id: 'u2', name: 'Rahul', email: 'rahul@example.com', isActive: true },
      },
      {
        _id: 'm3',
        role: 'manager',
        user: { _id: 'u3', name: 'Meera', email: 'meera@example.com', isActive: true },
      },
    ],
  });
  renderWithProviders(<IncidentFormPage />, {
    path: '/incidents/new',
    signedIn: true,
    extraRoutes: { '/incidents/inc-1': 'Incident page' },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('IncidentFormPage', () => {
  it('shows validation errors without calling the API', async () => {
    openNewFormAs('sde');

    await userEvent.type(await screen.findByLabelText('Title'), 'ab');
    await userEvent.click(screen.getByRole('button', { name: 'Create incident' }));

    expect(screen.getByText('Title must be at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText('Description is required')).toBeInTheDocument();
    expect(screen.getByText('Service is required')).toBeInTheDocument();
    expect(incidentsApi.createIncident).not.toHaveBeenCalled();
  });

  it('sends a valid incident for the selected team', async () => {
    incidentsApi.createIncident.mockResolvedValue({ _id: 'inc-1' });
    openNewFormAs('sde');

    await userEvent.type(await screen.findByLabelText('Title'), 'Checkout latency spike');
    await userEvent.type(screen.getByLabelText('Affected service'), 'checkout-api');
    await userEvent.type(screen.getByLabelText('Description'), 'p99 above 4s');
    await userEvent.selectOptions(screen.getByLabelText('Severity'), 'high');
    await userEvent.click(screen.getByRole('button', { name: 'Create incident' }));

    expect(incidentsApi.createIncident).toHaveBeenCalledWith({
      title: 'Checkout latency spike',
      description: 'p99 above 4s',
      service: 'checkout-api',
      severity: 'high',
      team: 'team-platform',
    });
    expect(await screen.findByText('Incident page')).toBeInTheDocument();
  });

  it('only offers the assignee field to roles that can assign', async () => {
    openNewFormAs('sde');
    await screen.findByLabelText('Title');
    expect(screen.queryByLabelText('Assignees (optional)')).not.toBeInTheDocument();
  });

  it('lets a Team Lead pick assignees by name and sends their emails', async () => {
    incidentsApi.createIncident.mockResolvedValue({ _id: 'inc-1' });
    openNewFormAs('team_lead');

    await userEvent.type(await screen.findByLabelText('Title'), 'Checkout latency spike');
    await userEvent.type(screen.getByLabelText('Affected service'), 'checkout-api');
    await userEvent.type(screen.getByLabelText('Description'), 'p99 above 4s');
    await userEvent.type(screen.getByLabelText('Assignees (optional)'), 'rah');
    await userEvent.click(await screen.findByText('Rahul'));
    await userEvent.type(screen.getByLabelText('Assignees (optional)'), 'mee');
    await userEvent.click(await screen.findByText('Meera'));
    await userEvent.click(screen.getByRole('button', { name: 'Create incident' }));

    expect(incidentsApi.createIncident).toHaveBeenCalledWith(
      expect.objectContaining({ assigneeEmails: ['rahul@example.com', 'meera@example.com'] })
    );
  });

  it('shows a server assignee error under the picker', async () => {
    incidentsApi.createIncident.mockRejectedValue(
      new ApiError(422, 'This person can’t be assigned to the incident', [
        { field: 'assigneeEmails', message: 'Must be an active Manager, Team Lead or SDE on this team' },
      ])
    );
    openNewFormAs('team_lead');

    await userEvent.type(await screen.findByLabelText('Title'), 'Checkout latency spike');
    await userEvent.type(screen.getByLabelText('Affected service'), 'checkout-api');
    await userEvent.type(screen.getByLabelText('Description'), 'p99 above 4s');
    await userEvent.type(screen.getByLabelText('Assignees (optional)'), 'rah');
    await userEvent.click(await screen.findByText('Rahul'));
    await userEvent.click(screen.getByRole('button', { name: 'Create incident' }));

    expect(
      await screen.findByText('Must be an active Manager, Team Lead or SDE on this team')
    ).toBeInTheDocument();
  });

  it('tells a Viewer they cannot report incidents', async () => {
    openNewFormAs('viewer');
    expect(await screen.findByText(/need to be a Manager, Team Lead or SDE/)).toBeInTheDocument();
  });
});
