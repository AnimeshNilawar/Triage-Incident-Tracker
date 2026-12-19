const mongoose = require('mongoose');
const policy = require('../src/policies/incidentPolicy');
const { diffFields, pickVersioned } = require('../src/utils/diffFields');

const id = () => new mongoose.Types.ObjectId();

const admin = { _id: id(), globalRole: 'admin' };
const me = { _id: id(), globalRole: 'member' };
const someoneElse = id();
const as = (role) => ({ role });

const incident = (overrides = {}) => ({ createdBy: someoneElse, assignees: [], ...overrides });

describe('incidentPolicy (permissions matrix)', () => {
  const roles = ['manager', 'team_lead', 'sde', 'viewer'];
  const matrix = {
    canCreate: { manager: true, team_lead: true, sde: true, viewer: false },
    canAssign: { manager: true, team_lead: true, sde: false, viewer: false },
    canChangeSeverity: { manager: true, team_lead: true, sde: false, viewer: false },
    canApproveResolution: { manager: true, team_lead: true, sde: false, viewer: false },
    canCloseOrReopen: { manager: true, team_lead: true, sde: false, viewer: false },
    canRevert: { manager: true, team_lead: true, sde: false, viewer: false },
    canDelete: { manager: false, team_lead: false, sde: false, viewer: false },
    canComment: { manager: true, team_lead: true, sde: true, viewer: false },
  };

  for (const [rule, expected] of Object.entries(matrix)) {
    it.each(roles)(`${rule}: %s`, (role) => {
      expect(policy[rule](me, as(role), incident())).toBe(expected[role]);
    });

    it(`${rule}: admin is allowed`, () => {
      expect(policy[rule](admin, null, incident())).toBe(true);
    });

    it(`${rule}: no membership is refused`, () => {
      expect(policy[rule](me, null, incident())).toBe(false);
    });
  }

  it('lets everyone on the team view, and nobody else', () => {
    expect(policy.canView(me, as('viewer'))).toBe(true);
    expect(policy.canView(me, null)).toBe(false);
    expect(policy.canView(admin, null)).toBe(true);
  });

  it('lets an SDE edit only incidents they created or are assigned', () => {
    expect(policy.canEdit(me, as('sde'), incident())).toBe(false);
    expect(policy.canEdit(me, as('sde'), incident({ createdBy: me._id }))).toBe(true);
    expect(policy.canEdit(me, as('sde'), incident({ assignees: [someoneElse, me._id] }))).toBe(true);
    expect(policy.canEdit(me, as('sde'), incident({ assignees: [someoneElse] }))).toBe(false);
    expect(policy.canEdit(me, as('viewer'), incident({ createdBy: me._id }))).toBe(false);
    expect(policy.canEdit(me, as('team_lead'), incident())).toBe(true);
  });

  it('lets an SDE move to investigating or propose only when assigned', () => {
    for (const rule of ['canMoveToInvestigating', 'canProposeResolution']) {
      expect(policy[rule](me, as('sde'), incident({ createdBy: me._id }))).toBe(false);
      expect(policy[rule](me, as('sde'), incident({ assignees: [someoneElse, me._id] }))).toBe(true);
      expect(policy[rule](me, as('manager'), incident())).toBe(true);
    }
  });

  it('accepts populated references as well as ids', () => {
    expect(policy.canEdit(me, as('sde'), incident({ assignees: [{ _id: me._id, name: 'Me' }] }))).toBe(true);
  });

  it('does not let Viewers be assigned', () => {
    expect(policy.canBeAssigned(as('viewer'))).toBe(false);
    expect(policy.canBeAssigned(as('sde'))).toBe(true);
    expect(policy.canBeAssigned(null)).toBe(false);
  });
});

describe('diffFields', () => {
  const stored = {
    title: 'DB down',
    description: 'Primary is unreachable',
    severity: 'high',
    status: 'open',
    assignees: [],
    service: 'db',
    team: id(),
    rootCause: '',
    resolutionNotes: '',
  };

  it('returns only the fields that actually changed', () => {
    const changes = diffFields(stored, { title: 'DB down', severity: 'critical', service: 'db' });
    expect(changes).toEqual([{ field: 'severity', from: 'high', to: 'critical' }]);
  });

  it('compares ids by value and treats undefined and null alike', () => {
    expect(diffFields(stored, { team: stored.team.toString() })).toEqual([]);
    expect(diffFields({ ...stored, rootCause: undefined }, { rootCause: null })).toEqual([]);
  });

  it('compares assignees as a set, so order alone is not a change', () => {
    const [a, b] = [id(), id()];
    const assigned = { ...stored, assignees: [a, b] };
    expect(diffFields(assigned, { assignees: [b.toString(), a.toString()] })).toEqual([]);
    expect(diffFields(assigned, { assignees: [b] })).toEqual([
      { field: 'assignees', from: [a.toString(), b.toString()].sort(), to: [b.toString()] },
    ]);
  });

  it('ignores fields that are not versioned', () => {
    expect(diffFields(stored, { currentVersion: 9, createdBy: id() })).toEqual([]);
  });

  it('snapshots versioned fields as plain values', () => {
    const snapshot = pickVersioned(stored);
    expect(snapshot.team).toBe(stored.team.toString());
    expect(Object.keys(snapshot)).toHaveLength(9);
  });
});
