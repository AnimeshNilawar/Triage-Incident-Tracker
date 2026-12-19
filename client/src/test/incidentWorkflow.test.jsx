import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './renderWithProviders';
import IncidentDetailPage from '../pages/IncidentDetailPage';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';
import * as incidentsApi from '../api/incidents';
import * as teamsApi from '../api/teams';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), fetchMe: vi.fn() }));
vi.mock('../api/teams', () => ({ getTeam: vi.fn() }));
vi.mock('../api/incidents', () => ({
  getIncident: vi.fn(),
  updateIncident: vi.fn(),
  deleteIncident: vi.fn(),
  transitionIncident: vi.fn(),
  escalateIncident: vi.fn(),
  listComments: vi.fn(),
  addComment: vi.fn(),
  listActivity: vi.fn(),
}));
vi.mock('../components/LazyMarkdown', () => ({
  MarkdownEditor: ({ label, value, onChange, error }) => (
    <>
      <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      {error && <span>{error}</span>}
    </>
  ),
  MarkdownView: ({ source }) => <div>{source}</div>,
}));

const platform = { _id: 'team-platform', name: 'Platform' };
const me = { _id: 'u1', name: 'Priya', email: 'priya@example.com' };
const someone = { _id: 'u2', name: 'Rahul', email: 'rahul@example.com' };
const base = {
  _id: 'inc-1',
  title: 'Database failover',
  description: 'Primary is down',
  severity: 'high',
  status: 'open',
  service: 'postgres',
  team: platform,
  assignees: [someone],
  createdBy: me,
  rootCause: '',
  resolutionNotes: '',
  currentVersion: 1,
};

async function openAs(role, overrides = {}, search = '') {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { ...me, globalRole: 'member' },
    memberships: [{ team: platform, role }],
  });
  teamsApi.getTeam.mockResolvedValue({ team: platform, members: [] });
  incidentsApi.getIncident.mockResolvedValue({ ...base, ...overrides });
  renderWithProviders(<IncidentDetailPage />, {
    path: '/incidents/inc-1',
    initialEntries: [`/incidents/inc-1${search}`],
    signedIn: true,
  });
  await screen.findByRole('heading', { name: 'Database failover' });
}

const button = (name) => screen.queryByRole('button', { name });

beforeEach(() => {
  vi.resetAllMocks();
});

describe('workflow actions', () => {
  it('offers only the moves that fit the status and role', async () => {
    await openAs('team_lead', { status: 'resolution_proposed' });
    expect(button('Approve resolution')).toBeInTheDocument();
    expect(button('Reject')).toBeInTheDocument();
    expect(button('Start investigating')).not.toBeInTheDocument();
    expect(button('Close incident')).not.toBeInTheDocument();
  });

  it('hides moves from an SDE who reported the incident but is not assigned', async () => {
    await openAs('sde');
    expect(screen.getByRole('link', { name: 'Edit' })).toBeInTheDocument();
    expect(button('Start investigating')).not.toBeInTheDocument();
  });

  it('shows the current step and who has to act', async () => {
    await openAs('viewer', { assignees: [me, someone] });
    const steps = within(screen.getByRole('list', { name: 'Progress' })).getAllByRole('listitem');
    expect(steps).toHaveLength(5);
    expect(steps[0]).toHaveAttribute('aria-current', 'step');
    expect(steps[1]).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Waiting for you and Rahul to start investigating.')).toBeInTheDocument();
  });

  it('lets an assigned SDE start investigating', async () => {
    incidentsApi.transitionIncident.mockResolvedValue({ ...base, assignees: [me], status: 'investigating' });
    await openAs('sde', { assignees: [me] });
    await userEvent.click(button('Start investigating'));

    expect(incidentsApi.transitionIncident).toHaveBeenCalledWith('inc-1', 'investigate', undefined);
    expect(await screen.findByRole('button', { name: 'Propose resolution' })).toBeInTheDocument();
  });

  it('requires a root cause, then sends the proposal', async () => {
    const proposed = { ...base, status: 'resolution_proposed', rootCause: 'Pool exhausted' };
    incidentsApi.transitionIncident.mockResolvedValue(proposed);
    await openAs('team_lead', { status: 'investigating' });
    await userEvent.click(button('Propose resolution'));

    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Propose resolution' }));
    expect(dialog.getByText('Root cause is required')).toBeInTheDocument();
    expect(incidentsApi.transitionIncident).not.toHaveBeenCalled();

    await userEvent.type(dialog.getByLabelText('Root cause'), 'Pool exhausted');
    await userEvent.click(dialog.getByRole('button', { name: 'Propose resolution' }));
    expect(incidentsApi.transitionIncident).toHaveBeenCalledWith('inc-1', 'propose-resolution', {
      rootCause: 'Pool exhausted',
      resolutionNotes: '',
    });
    expect(await screen.findByRole('heading', { name: 'Root cause' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the text and reloads the incident when someone else got there first', async () => {
    incidentsApi.transitionIncident.mockRejectedValue(new ApiError(409, 'Changed by someone else'));
    await openAs('team_lead', { status: 'resolution_proposed' });
    await userEvent.click(button('Reject'));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.type(dialog.getByLabelText('Reason'), 'Check the replica');
    await userEvent.click(dialog.getByRole('button', { name: 'Reject resolution' }));

    expect(await dialog.findByText('Changed by someone else')).toBeInTheDocument();
    expect(dialog.getByLabelText('Reason')).toHaveValue('Check the replica');
    await waitFor(() => expect(incidentsApi.getIncident).toHaveBeenCalledTimes(2));
  });
});

describe('escalation', () => {
  const meera = { _id: 'u5', name: 'Meera', email: 'meera@example.com', isActive: true };

  it('escalates a critical incident to a manager of the team', async () => {
    incidentsApi.escalateIncident.mockResolvedValue({ ...base, severity: 'critical', escalatedTo: meera });
    await openAs('sde', { severity: 'critical' });
    teamsApi.getTeam.mockResolvedValue({
      team: platform,
      members: [
        { _id: 'm1', role: 'sde', user: someone },
        { _id: 'm5', role: 'manager', user: meera },
      ],
    });
    await userEvent.click(button('Escalate'));

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getAllByRole('option').map((o) => o.textContent)).toEqual(['Meera (meera@example.com)']);
    await userEvent.type(dialog.getByLabelText('Reason (optional)'), 'Need help');
    await userEvent.click(dialog.getByRole('button', { name: 'Escalate incident' }));
    expect(incidentsApi.escalateIncident).toHaveBeenCalledWith('inc-1', {
      managerEmail: 'meera@example.com',
      reason: 'Need help',
    });
    expect(await screen.findByText('Escalated to')).toBeInTheDocument();
  });

  it('says so when the team has no manager, and is hidden for lower severities', async () => {
    await openAs('sde', { severity: 'critical' });
    await userEvent.click(button('Escalate'));
    expect(await screen.findByText('This team has no manager to escalate to')).toBeInTheDocument();
  });

  it('is not offered below critical', async () => {
    await openAs('sde');
    expect(button('Escalate')).not.toBeInTheDocument();
  });
});

describe('comments and timeline tabs', () => {
  const comment = (id, body) => ({ _id: id, body, author: someone, createdAt: '2026-12-18T10:00:00Z' });

  it('lists comments, loads older ones and adds a new one on top', async () => {
    incidentsApi.listComments
      .mockResolvedValueOnce({ items: [comment('c2', 'Second')], nextCursor: 'c2' })
      .mockResolvedValueOnce({ items: [comment('c1', 'First')], nextCursor: null });
    incidentsApi.addComment.mockResolvedValue(comment('c3', 'Third'));
    await openAs('sde');
    await userEvent.click(button('Comments'));

    await userEvent.click(await screen.findByRole('button', { name: 'Show older' }));
    expect(incidentsApi.listComments).toHaveBeenLastCalledWith('inc-1', { before: 'c2' });
    await screen.findByText('First');
    expect(button('Show older')).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Add a comment'), ' Third ');
    await userEvent.click(button('Post comment'));
    await screen.findByText('Third');
    expect(incidentsApi.addComment).toHaveBeenCalledWith('inc-1', 'Third');
    expect(screen.getByLabelText('Add a comment')).toHaveValue('');
    const newest = screen.getAllByRole('listitem').find((item) => item.className === 'comment');
    expect(newest).toHaveTextContent('Third');
  });

  it('shows a Viewer the comments without the form', async () => {
    incidentsApi.listComments.mockResolvedValue({ items: [], nextCursor: null });
    await openAs('viewer', {}, '?tab=comments');
    expect(await screen.findByText('No comments yet.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument();
  });

  it('shows the timeline and reloads it after a status move', async () => {
    incidentsApi.listActivity.mockResolvedValue({
      items: [
        {
          _id: 'a1',
          type: 'status_changed',
          actor: me,
          text: 'Priya moved status from Resolution proposed to Investigating',
          note: 'Check the replica',
          createdAt: new Date().toISOString(),
        },
        { _id: 'a0', type: 'created', actor: me, text: 'Priya created the incident', createdAt: '2026-01-05T10:00:00Z' },
      ],
      nextCursor: null,
    });
    incidentsApi.transitionIncident.mockResolvedValue({ ...base, status: 'investigating', currentVersion: 2 });
    await openAs('team_lead', {}, '?tab=timeline');
    expect(await screen.findByText(/moved status from Resolution proposed/)).toBeInTheDocument();
    expect(screen.getByText('Check the replica')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /2026/ })).toBeInTheDocument();

    await userEvent.click(button('Start investigating'));
    await waitFor(() => expect(incidentsApi.listActivity).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/moved status from Resolution proposed/)).toBeInTheDocument();
  });
});
