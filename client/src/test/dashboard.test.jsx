import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import DashboardPage from '../pages/DashboardPage';
import { formatDuration, overallMean } from '../components/DashboardWidgets';
import { timeAgo } from '../utils/incidentLabels';
import * as authApi from '../api/auth';
import * as dashboardApi from '../api/dashboard';
import * as incidentsApi from '../api/incidents';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/dashboard', () => ({ getDashboard: vi.fn() }));
vi.mock('../api/incidents', () => ({ transitionIncident: vi.fn() }));
// Charts need a real layout; here their data is enough.
vi.mock('../components/LazyCharts', () => ({
  CountBars: ({ data }) => <p>{data.map((d) => `${d.label}: ${d.count}`).join(', ')}</p>,
  TrendLine: ({ data }) => <p>{data.length} days</p>,
}));

const platform = { _id: 't1', name: 'Platform' };
const payments = { _id: 't2', name: 'Payments' };

const incident = (title) => ({
  _id: title,
  title,
  severity: 'high',
  status: 'investigating',
  team: platform,
  createdAt: '2026-12-18T10:00:00Z',
});
const sde = { role: 'sde', widgets: { assigned: [incident('API latency')], proposals: [], recentlyResolved: [] } };
const manager = {
  role: 'manager',
  widgets: {
    openBySeverity: [{ value: 'high', count: 2 }],
    meanTimeToResolve: [
      { team: platform, hours: 26, resolved: 2 },
      { team: payments, hours: null, resolved: 0 },
    ],
    trend: [{ date: '2026-12-18', count: 3 }],
    escalations: [],
  },
};

function openAs(memberships, globalRole = 'member') {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Priya', email: 'p@example.com', globalRole },
    memberships,
  });
  renderWithProviders(<DashboardPage />, { path: '/', signedIn: true });
}
const optionTexts = () => screen.getAllByRole('option').map((o) => o.textContent);

beforeEach(() => {
  vi.resetAllMocks();
});

describe('DashboardPage', () => {
  it('shows the widgets for the role on the chosen team and switches with it', async () => {
    dashboardApi.getDashboard.mockImplementation(async (team) => (team === 't1' ? manager : sde));
    openAs([
      { team: platform, role: 'manager' },
      { team: payments, role: 'sde' },
    ]);

    expect(await screen.findByText('High: 2')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '26 h' })).toBeInTheDocument();
    expect(screen.getByText('No open escalations.')).toBeInTheDocument();
    expect(optionTexts()).toEqual(['Platform (Manager)', 'Payments (SDE)']);

    await userEvent.selectOptions(screen.getByLabelText('Viewing as'), 'Payments (SDE)');
    expect(await screen.findByRole('link', { name: 'API latency' })).toBeInTheDocument();
    expect(dashboardApi.getDashboard).toHaveBeenLastCalledWith('t2');
    expect(localStorage.getItem('triage.team')).toBe('t2');
  });

  it('offers a manager of several teams all of them at once', async () => {
    dashboardApi.getDashboard.mockResolvedValue(manager);
    openAs([
      { team: platform, role: 'manager' },
      { team: payments, role: 'manager' },
    ]);
    await screen.findByText('High: 2');
    expect(optionTexts()[0]).toBe('All teams I manage (Manager)');
    expect(dashboardApi.getDashboard).toHaveBeenLastCalledWith('managed');
  });

  it('starts an admin on the whole platform', async () => {
    dashboardApi.getDashboard.mockResolvedValue({
      role: 'admin',
      widgets: {
        totals: { incidents: 12, unresolved: 4, teams: 3, users: 9 },
        incidentsByTeam: [{ team: platform, count: 12 }],
        roleChanges: [{ _id: 'a1', text: 'Asha added Rahul to Platform as SDE', createdAt: '2026-12-18T10:00:00Z' }],
        recentActivity: [],
      },
    });
    openAs([], 'admin');
    expect(await screen.findByText('Asha added Rahul to Platform as SDE')).toBeInTheDocument();
    expect(dashboardApi.getDashboard).toHaveBeenCalledWith(undefined);
  });

  it('opens the matching incidents from a number', async () => {
    dashboardApi.getDashboard.mockResolvedValue(manager);
    openAs([{ team: platform, role: 'manager' }]);
    expect(await screen.findByRole('link', { name: '2 unresolved' })).toHaveAttribute(
      'href',
      '/incidents?team=t1&status=unresolved'
    );
  });

  it('does not link a number when the list would show other teams too', async () => {
    dashboardApi.getDashboard.mockResolvedValue(manager);
    openAs([
      { team: platform, role: 'manager' },
      { team: payments, role: 'manager' },
      { team: { _id: 't3', name: 'Search' }, role: 'sde' },
    ]);
    await screen.findByText('High: 2');
    expect(screen.queryByRole('link', { name: /unresolved/ })).not.toBeInTheDocument();
  });

  it('lets a Team Lead approve from the dashboard, then refreshes it', async () => {
    const proposed = { ...incident('API latency'), status: 'resolution_proposed', rootCause: 'A **slow** query.' };
    const lead = (pendingApprovals) => ({
      role: 'team_lead',
      widgets: { workload: [], openByStatus: [], pendingApprovals, oldestUnresolved: [] },
    });
    dashboardApi.getDashboard.mockResolvedValueOnce(lead([proposed])).mockResolvedValueOnce(lead([]));
    incidentsApi.transitionIncident.mockResolvedValue({ ...proposed, status: 'resolved' });
    openAs([{ team: platform, role: 'team_lead' }]);

    const row = (await screen.findByRole('link', { name: 'API latency' })).closest('li');
    expect(row).toHaveTextContent('Root cause: A slow query.');
    expect(within(row).getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    await userEvent.click(within(row).getByRole('button', { name: 'Approve resolution' }));

    expect(incidentsApi.transitionIncident).toHaveBeenCalledWith('API latency', 'approve-resolution', undefined);
    await waitFor(() => expect(screen.getByText(/^Nothing to approve\./)).toBeInTheDocument());
  });

  it('tells someone without a team what to do, and does not ask the API', async () => {
    openAs([]);
    expect(await screen.findByText(/not on any team yet/)).toBeInTheDocument();
    expect(dashboardApi.getDashboard).not.toHaveBeenCalled();
  });

  it('shows durations in a readable unit', () => {
    expect([1.5, 26, 84].map(formatDuration)).toEqual(['90 min', '26 h', '3.5 days']);
  });

  it('weighs the average time to resolve by incidents, not teams', () => {
    expect(overallMean([{ hours: 10, resolved: 3 }, { hours: 50, resolved: 1 }, { hours: null, resolved: 0 }])).toBe(20);
    expect(overallMean([{ hours: null, resolved: 0 }])).toBeNull();
  });

  it('shows how long ago something happened', () => {
    const now = Date.parse('2026-12-20T12:00:00Z');
    const ago = (minutes) => timeAgo(new Date(now - minutes * 60000).toISOString(), now);
    expect([0.5, 5, 130, 1500, 4400].map(ago)).toEqual(['just now', '5 min ago', '2h ago', '1 day ago', '3 days ago']);
    expect(ago(60 * 24 * 45)).toMatch(/2026/);
  });
});
