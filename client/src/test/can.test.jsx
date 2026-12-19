import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from './renderWithProviders';
import Can from '../components/Can';
import { can } from '../utils/permissions';
import * as authApi from '../api/auth';
import { useAuth } from '../context/AuthContext';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  fetchMe: vi.fn(),
}));

const platform = { _id: 'team-platform', name: 'Platform' };
const payments = { _id: 'team-payments', name: 'Payments' };

function signInAs({ globalRole = 'member', memberships = [] }) {
  localStorage.setItem('triage.token', 'jwt-token');
  authApi.fetchMe.mockResolvedValue({
    user: { _id: 'u1', name: 'Priya', email: 'priya@example.com', globalRole },
    memberships,
  });
}

// Rendered alongside each case so the test can wait for the session to load
// before asserting anything.
function SignedIn({ children }) {
  const { user } = useAuth();
  return user ? (
    <>
      <span>Signed in</span>
      {children}
    </>
  ) : null;
}

const renderSignedIn = async (element) => {
  renderWithProviders(<SignedIn>{element}</SignedIn>);
  await screen.findByText('Signed in');
};

const ManageButton = (props) => (
  <Can action="manageMembers" fallback={<span>No access</span>} {...props}>
    <button type="button">Add member</button>
  </Can>
);

beforeEach(() => {
  vi.resetAllMocks();
});

describe('<Can>', () => {
  it('hides the button from an SDE', async () => {
    signInAs({ memberships: [{ team: platform, role: 'sde' }] });
    await renderSignedIn(<ManageButton />);

    expect(screen.getByText('No access')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add member' })).not.toBeInTheDocument();
  });

  it('shows the button to a Team Lead', async () => {
    signInAs({ memberships: [{ team: platform, role: 'team_lead' }] });
    await renderSignedIn(<ManageButton />);

    expect(screen.getByRole('button', { name: 'Add member' })).toBeInTheDocument();
  });

  it('uses the role on the team it is asked about', async () => {
    signInAs({
      memberships: [
        { team: platform, role: 'team_lead' },
        { team: payments, role: 'sde' },
      ],
    });
    await renderSignedIn(
      <>
        <ManageButton teamId={platform._id} />
        <ManageButton teamId={payments._id} />
      </>
    );

    expect(screen.getAllByRole('button', { name: 'Add member' })).toHaveLength(1);
    expect(screen.getAllByText('No access')).toHaveLength(1);
  });

  it('lets an admin create teams without any membership', async () => {
    signInAs({ globalRole: 'admin' });
    await renderSignedIn(
      <Can action="createTeam">
        <button type="button">New team</button>
      </Can>
    );

    expect(screen.getByRole('button', { name: 'New team' })).toBeInTheDocument();
  });
});

describe('can()', () => {
  const member = { globalRole: 'member' };
  const admin = { globalRole: 'admin' };

  it('matches the server team policy', () => {
    expect(can('createTeam', { user: member, role: 'manager' })).toBe(false);
    expect(can('createTeam', { user: admin, role: null })).toBe(true);
    expect(can('manageMembers', { user: member, role: 'manager' })).toBe(true);
    expect(can('manageMembers', { user: member, role: 'viewer' })).toBe(false);
    expect(can('assignManagerRole', { user: member, role: 'team_lead' })).toBe(false);
  });

  it('gives every assigned SDE the assignee rights', () => {
    const user = { _id: 'u1', globalRole: 'member' };
    const incident = { createdBy: { _id: 'u9' }, assignees: [{ _id: 'u2' }, { _id: 'u1' }] };
    expect(can('editIncident', { user, role: 'sde', incident })).toBe(true);
    expect(can('proposeResolution', { user, role: 'sde', incident })).toBe(true);
    expect(can('editIncident', { user, role: 'sde', incident: { ...incident, assignees: [] } })).toBe(false);
  });

  it('throws for an unknown action so typos are caught', () => {
    expect(() => can('fly', { user: member })).toThrow('Unknown permission: fly');
  });
});
