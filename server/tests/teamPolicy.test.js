const policy = require('../src/policies/teamPolicy');

const admin = { globalRole: 'admin' };
const member = { globalRole: 'member' };
const as = (role) => ({ role });

describe('teamPolicy', () => {
  it('lets only admins create teams', () => {
    expect(policy.canCreateTeam(admin)).toBe(true);
    expect(policy.canCreateTeam(member)).toBe(false);
  });

  it('shows a team to admins and its members only', () => {
    expect(policy.canViewTeam(admin, null)).toBe(true);
    expect(policy.canViewTeam(member, as('viewer'))).toBe(true);
    expect(policy.canViewTeam(member, null)).toBe(false);
  });

  it.each([
    ['manager', true],
    ['team_lead', true],
    ['sde', false],
    ['viewer', false],
  ])('a %s may manage members: %s', (role, expected) => {
    expect(policy.canManageMembers(member, as(role))).toBe(expected);
  });

  it('lets admins manage members of any team', () => {
    expect(policy.canManageMembers(admin, null)).toBe(true);
  });

  it('keeps the Manager role in admin hands', () => {
    expect(policy.canAssignRoles(member, 'sde', 'team_lead')).toBe(true);
    expect(policy.canAssignRoles(member, 'sde', 'manager')).toBe(false);
    expect(policy.canAssignRoles(member, 'manager')).toBe(false);
    expect(policy.canAssignRoles(admin, 'manager')).toBe(true);
  });
});
