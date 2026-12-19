const request = require('supertest');
const app = require('../src/app');
const Incident = require('../src/models/Incident');
const IncidentRevision = require('../src/models/IncidentRevision');
const { seed, emailOf, DEMO_PASSWORD } = require('../scripts/seed');
const { createUser, createTeam, auth } = require('./helpers');

const login = async (key) => {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: emailOf(key), password: DEMO_PASSWORD });
  return res.body.data;
};
const dashboard = (actor, team) =>
  request(app)
    .get('/api/dashboard')
    .query(team ? { team: String(team) } : {})
    .set(auth(actor.token));
const teamId = async (actor, name) => {
  const res = await request(app).get('/api/teams').set(auth(actor.token));
  return res.body.data.find((t) => t.name === name)?._id;
};
const titles = (items) => items.map((i) => i.title);
const counts = (rows) => Object.fromEntries(rows.map((r) => [r.value, r.count]));

describe('GET /api/dashboard on the seeded data', () => {
  beforeEach(async () => {
    await seed();
  });

  it('gives an admin platform totals and activity', async () => {
    const { role, widgets } = (await dashboard(await login('admin'))).body.data;
    expect(role).toBe('admin');
    expect(widgets.totals).toEqual({ incidents: 10, unresolved: 7, teams: 2, users: 8 });
    expect(widgets.incidentsByTeam.map((r) => [r.team.name, r.count])).toEqual([
      ['Payments', 3],
      ['Platform', 7],
    ]);
    expect(widgets.roleChanges[0].text).toBe('Asha Admin added Neha Sde to Payments as SDE');
    expect(widgets.recentActivity).toHaveLength(10);
    expect(widgets.recentActivity[0]).toMatchObject({
      actor: { name: 'Arjun Lead' },
      text: 'Arjun Lead created the incident',
      incident: { title: 'Checkout button unresponsive on Safari' },
    });
  });

  it('gives a manager one team, or every team they manage', async () => {
    const manager = await login('manager');
    const all = (await dashboard(manager, 'managed')).body.data;
    expect(all.role).toBe('manager');
    expect(counts(all.widgets.openBySeverity)).toEqual({ low: 1, medium: 3, high: 1, critical: 2 });
    expect(all.widgets.meanTimeToResolve.map((r) => [r.team.name, r.hours, r.resolved])).toEqual([
      ['Payments', 32, 1],
      ['Platform', 26, 2],
    ]);
    expect(titles(all.widgets.escalations)).toEqual(['Card declines spike for one bank']);
    expect(all.widgets.trend).toHaveLength(30);
    expect(all.widgets.trend.reduce((sum, d) => sum + d.count, 0)).toBe(10);

    const payments = (await dashboard(manager, await teamId(manager, 'Payments'))).body.data;
    expect(counts(payments.widgets.openBySeverity)).toEqual({ low: 0, medium: 1, high: 0, critical: 1 });
    expect(payments.widgets.meanTimeToResolve).toHaveLength(1);
  });

  it('keeps a Team Lead’s numbers to their own team', async () => {
    const lead = await login('lead');
    const { role, widgets } = (await dashboard(lead, await teamId(lead, 'Platform'))).body.data;
    expect(role).toBe('team_lead');
    expect(counts(widgets.openByStatus)).toEqual({ open: 3, investigating: 1, resolution_proposed: 1 });
    expect(Object.fromEntries(widgets.workload.map((w) => [w.user.name, w.count]))).toEqual({
      'Neha Sde': 1,
      'Rahul Sde': 3,
      'Meera Manager': 0,
      'Priya Lead': 0,
    });
    expect(titles(widgets.pendingApprovals)).toEqual(['API latency above 2s at peak']);
    expect(widgets.pendingApprovals[0].rootCause).toContain('connection pool');
    expect(titles(widgets.oldestUnresolved)).toEqual([
      'Alert emails are sent twice',
      'Nightly backup skipped a run',
      'API latency above 2s at peak',
      'Search index out of date',
      'SSO users can’t log in',
    ]);
  });

  it('changes the widgets with the role on the chosen team', async () => {
    const lead = await login('lead');
    const { role, widgets } = (await dashboard(lead, await teamId(lead, 'Payments'))).body.data;
    expect(role).toBe('sde');
    expect(titles(widgets.assigned)).toEqual(['Card declines spike for one bank']);
    expect(titles(widgets.recentlyResolved)).toEqual(['Refunds stuck in pending']);
    expect(widgets.proposals).toEqual([]);
  });

  it('gives an SDE their own queue and proposals', async () => {
    const { role, widgets } = (await dashboard(await login('sde'))).body.data;
    expect(role).toBe('sde');
    expect(titles(widgets.assigned)).toEqual([
      'Nightly backup skipped a run',
      'API latency above 2s at peak',
      'SSO users can’t log in',
    ]);
    expect(titles(widgets.proposals)).toEqual(['API latency above 2s at peak']);
    expect(titles(widgets.recentlyResolved)).toEqual(['Database failover took 12 minutes']);
  });

  it('gives a Viewer a status summary and their team’s activity', async () => {
    const { role, widgets } = (await dashboard(await login('viewer'))).body.data;
    expect(role).toBe('viewer');
    expect(counts(widgets.byStatus)).toEqual({
      open: 3,
      investigating: 1,
      resolution_proposed: 1,
      resolved: 1,
      closed: 1,
    });
    expect(widgets.recentActivity.map((a) => a.incident.title)).not.toContain('Card declines spike for one bank');
  });

  it('answers 404 for a team the user is not on, and 400 for a bad one', async () => {
    const viewer = await login('viewer');
    const payments = await teamId(await login('admin'), 'Payments');
    expect((await dashboard(viewer, payments)).status).toBe(404);
    expect((await dashboard(viewer, 'managed')).status).toBe(404);
    expect((await dashboard(viewer, 'nope')).status).toBe(400);
  });

  it('shows an admin a team they are not on as its manager would', async () => {
    const admin = await login('admin');
    const res = await dashboard(admin, await teamId(admin, 'Payments'));
    expect(res.body.data.role).toBe('manager');
  });

  it('seeds consistent history, and refuses to run twice', async () => {
    for (const incident of await Incident.find()) {
      const revisions = await IncidentRevision.find({ incident: incident._id }).sort({ version: 1 });
      expect(revisions).toHaveLength(incident.currentVersion);
      expect(revisions[0].createdAt).toEqual(incident.createdAt);
      expect(revisions.at(-1).snapshot.status).toBe(incident.status);
    }
    await expect(seed()).rejects.toThrow(/already exist/);
    expect(await Incident.countDocuments()).toBe(10);
  });
});

describe('GET /api/dashboard without seed data', () => {
  it('gives someone with no team an empty dashboard', async () => {
    const res = await dashboard(await createUser());
    expect(res.body.data).toEqual({ role: null, widgets: {} });
  });

  it('reports no mean time for a team that has resolved nothing', async () => {
    const manager = await createUser();
    await createTeam('Quiet', [[manager.user, 'manager']]);
    const { widgets } = (await dashboard(manager)).body.data;
    expect(widgets.meanTimeToResolve[0]).toMatchObject({ hours: null, resolved: 0 });
  });
});
