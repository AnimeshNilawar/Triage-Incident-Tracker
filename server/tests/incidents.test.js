const request = require('supertest');
const app = require('../src/app');
const Incident = require('../src/models/Incident');
const IncidentRevision = require('../src/models/IncidentRevision');
const ActivityLog = require('../src/models/ActivityLog');
const { createUser, createTeam, auth } = require('./helpers');

const baseIncident = (team) => ({
  title: 'Checkout latency spike',
  description: '## Impact\nCheckout p99 above **4s**.',
  severity: 'high',
  service: 'checkout-api',
  team: team._id.toString(),
});

const emailsOf = (res) => res.body.data.assignees.map((a) => a.email).sort();

describe('incidents', () => {
  let admin;
  let manager;
  let lead;
  let sde;
  let otherSde;
  let viewer;
  let outsider;
  let platform;
  let payments;

  beforeEach(async () => {
    admin = await createUser({ globalRole: 'admin' });
    manager = await createUser();
    lead = await createUser();
    sde = await createUser();
    otherSde = await createUser();
    viewer = await createUser();
    outsider = await createUser();
    platform = await createTeam('Platform', [
      [manager.user, 'manager'],
      [lead.user, 'team_lead'],
      [sde.user, 'sde'],
      [otherSde.user, 'sde'],
      [viewer.user, 'viewer'],
    ]);
    // The Platform lead is only an SDE on Payments: two memberships, two roles.
    payments = await createTeam('Payments', [
      [outsider.user, 'team_lead'],
      [lead.user, 'sde'],
    ]);
  });

  const create = (actor, body) =>
    request(app).post('/api/incidents').set(auth(actor.token)).send(body);
  const patch = (actor, incident, body) =>
    request(app).patch(`/api/incidents/${incident._id}`).set(auth(actor.token)).send(body);
  const get = (actor, incident) =>
    request(app).get(`/api/incidents/${incident._id}`).set(auth(actor.token));

  describe('POST /api/incidents', () => {
    it('creates an open incident with revision 1 and a timeline entry', async () => {
      const res = await create(sde, baseIncident(platform));

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        title: 'Checkout latency spike',
        status: 'open',
        severity: 'high',
        currentVersion: 1,
        team: { name: 'Platform' },
        createdBy: { email: sde.user.email },
        assignees: [],
      });

      const revisions = await IncidentRevision.find({ incident: res.body.data._id });
      expect(revisions).toHaveLength(1);
      expect(revisions[0]).toMatchObject({ version: 1, message: 'Created' });
      expect(revisions[0].snapshot.title).toBe('Checkout latency spike');
      expect(await ActivityLog.countDocuments({ incident: res.body.data._id, type: 'created' })).toBe(1);
    });

    it('returns 400 with field errors for an invalid payload', async () => {
      const res = await create(sde, { title: 'x', severity: 'apocalyptic', team: 'nope' });

      expect(res.status).toBe(400);
      expect(res.body.errors.map((e) => e.field).sort()).toEqual([
        'description',
        'service',
        'severity',
        'team',
        'title',
      ]);
    });

    it('refuses a Viewer (403) and a team the user is not on (422)', async () => {
      expect((await create(viewer, baseIncident(platform))).status).toBe(403);

      const res = await create(sde, baseIncident(payments));
      expect(res.status).toBe(422);
      expect(res.body.errors[0].field).toBe('team');
    });

    it('lets a Team Lead assign several people by email, but not an SDE', async () => {
      const assigned = await create(lead, {
        ...baseIncident(platform),
        assigneeEmails: [sde.user.email, otherSde.user.email, sde.user.email.toUpperCase()],
      });
      expect(assigned.status).toBe(201);
      expect(emailsOf(assigned)).toEqual([sde.user.email, otherSde.user.email].sort());

      const refused = await create(sde, { ...baseIncident(platform), assigneeEmails: [sde.user.email] });
      expect(refused.status).toBe(403);
    });

    it('only assigns active Managers, Team Leads and SDEs of the team', async () => {
      for (const email of [viewer.user.email, outsider.user.email, 'nobody@example.com']) {
        const res = await create(lead, { ...baseIncident(platform), assigneeEmails: [sde.user.email, email] });
        expect(res.status).toBe(422);
        expect(res.body.errors).toHaveLength(1);
        expect(res.body.errors[0].field).toBe('assigneeEmails');
        expect(res.body.errors[0].message).toContain(email);
      }
    });

    it('refuses more than 10 assignees', async () => {
      const assigneeEmails = Array.from({ length: 11 }, (_, i) => `person${i}@example.com`);
      const res = await create(lead, { ...baseIncident(platform), assigneeEmails });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].field).toBe('assigneeEmails');
    });
  });

  describe('GET /api/incidents', () => {
    beforeEach(async () => {
      const seed = [
        { title: 'Database failover', severity: 'critical', service: 'postgres', status: 'investigating' },
        { title: 'Slow dashboard', severity: 'low', service: 'web', assignees: [otherSde.user._id, sde.user._id] },
        { title: 'Login errors', severity: 'high', service: 'auth' },
      ];
      for (const fields of seed) {
        await Incident.create({
          description: 'details',
          team: platform._id,
          createdBy: lead.user._id,
          ...fields,
        });
      }
      await Incident.create({
        title: 'Card declines',
        description: 'details',
        service: 'payments-api',
        team: payments._id,
        createdBy: outsider.user._id,
      });
    });

    const list = (actor, query = '') =>
      request(app).get(`/api/incidents${query}`).set(auth(actor.token));

    it('shows a member only their teams, and an admin every team', async () => {
      expect((await list(sde)).body.data.total).toBe(3);
      expect((await list(lead)).body.data.total).toBe(4);
      expect((await list(admin)).body.data.total).toBe(4);
    });

    it('filters by status, severity, service and team', async () => {
      await Incident.updateOne({ title: 'Slow dashboard' }, { status: 'resolved' });
      expect((await list(lead, '?status=unresolved')).body.data.items.map((i) => i.title).sort()).toEqual([
        'Card declines',
        'Database failover',
        'Login errors',
      ]);
      expect((await list(lead, '?status=investigating')).body.data.items.map((i) => i.title)).toEqual([
        'Database failover',
      ]);
      expect((await list(lead, '?severity=high')).body.data.items.map((i) => i.title)).toEqual([
        'Login errors',
      ]);
      expect((await list(lead, '?service=POST')).body.data.items.map((i) => i.title)).toEqual([
        'Database failover',
      ]);
      expect((await list(lead, `?team=${payments._id}`)).body.data.total).toBe(1);
    });

    it('returns nothing for a team the user cannot see', async () => {
      const res = await list(sde, `?team=${payments._id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.total).toBe(0);
    });

    it('searches titles by substring, literally', async () => {
      expect((await list(lead, '?q=data')).body.data.items.map((i) => i.title)).toEqual([
        'Database failover',
      ]);
      expect((await list(lead, '?q=.*')).body.data.total).toBe(0);
    });

    it('filters by assignee: me, none and a person', async () => {
      expect((await list(lead, `?assignee=${otherSde.user._id}`)).body.data.items.map((i) => i.title)).toEqual([
        'Slow dashboard',
      ]);
      expect((await list(lead, '?assignee=me')).body.data.total).toBe(0);
      expect((await list(sde, '?assignee=me')).body.data.items.map((i) => i.title)).toEqual([
        'Slow dashboard',
      ]);
      expect((await list(sde, '?assignee=none')).body.data.total).toBe(2);
    });

    it('paginates newest first and leaves out long text', async () => {
      const page1 = await list(lead, '?limit=3&page=1');
      const page2 = await list(lead, '?limit=3&page=2');

      expect(page1.body.data.items).toHaveLength(3);
      expect(page2.body.data.items).toHaveLength(1);
      expect(page1.body.data.items[0].title).toBe('Card declines');
      expect(page1.body.data.items[0].description).toBeUndefined();
    });

    it('rejects invalid filters', async () => {
      expect((await list(lead, '?status=done')).status).toBe(400);
      expect((await list(lead, '?team=abc')).status).toBe(400);
    });
  });

  describe('GET /api/incidents/:id', () => {
    it('returns the incident to a team member, including a Viewer', async () => {
      const { body } = await create(sde, baseIncident(platform));
      const res = await get(viewer, body.data);
      expect(res.status).toBe(200);
      expect(res.body.data.description).toContain('## Impact');
    });

    it('answers 404 to someone outside the team, and 400 to a bad id', async () => {
      const { body } = await create(sde, baseIncident(platform));
      expect((await get(outsider, body.data)).status).toBe(404);
      expect((await get(sde, { _id: 'not-an-id' })).status).toBe(400);
    });
  });

  describe('PATCH /api/incidents/:id', () => {
    let incident;

    beforeEach(async () => {
      incident = (await create(sde, baseIncident(platform))).body.data;
    });

    it('updates fields, writes exactly one revision and the timeline', async () => {
      const res = await patch(sde, incident, {
        title: 'Checkout latency spike (EU)',
        service: 'checkout-api',
        message: 'Scope narrowed to EU',
      });

      expect(res.status).toBe(200);
      expect(res.body.data.currentVersion).toBe(2);

      const revisions = await IncidentRevision.find({ incident: incident._id }).sort({ version: 1 }).lean();
      expect(revisions).toHaveLength(2);
      expect(revisions[1].changes).toEqual([
        { field: 'title', from: 'Checkout latency spike', to: 'Checkout latency spike (EU)' },
      ]);
      expect(revisions[1].message).toBe('Scope narrowed to EU');
      expect(revisions[1].snapshot.title).toBe('Checkout latency spike (EU)');

      const entry = await ActivityLog.findOne({ incident: incident._id, type: 'updated' });
      expect(entry).toMatchObject({ field: 'title', to: 'Checkout latency spike (EU)' });
    });

    it('writes nothing when nothing changed', async () => {
      const res = await patch(sde, incident, { title: incident.title, severity: 'high' });

      expect(res.status).toBe(200);
      expect(res.body.data.currentVersion).toBe(1);
      expect(await IncidentRevision.countDocuments({ incident: incident._id })).toBe(1);
    });

    it('rejects status changes and unknown fields', async () => {
      const res = await patch(lead, incident, { status: 'closed' });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].message).toMatch(/status/);
    });

    it('lets the Team Lead assign and change severity', async () => {
      const res = await patch(lead, incident, { assigneeEmails: [otherSde.user.email], severity: 'critical' });

      expect(res.status).toBe(200);
      expect(emailsOf(res)).toEqual([otherSde.user.email]);
      expect(res.body.data.severity).toBe('critical');
      expect(await ActivityLog.countDocuments({ incident: incident._id, type: 'assigned' })).toBe(1);
    });

    it('removes one assignee, then everyone with an empty list', async () => {
      await patch(lead, incident, { assigneeEmails: [sde.user.email, otherSde.user.email] });

      const one = await patch(lead, incident, { assigneeEmails: [otherSde.user.email] });
      expect(emailsOf(one)).toEqual([otherSde.user.email]);
      const revision = await IncidentRevision.findOne({ incident: incident._id, version: 3 }).lean();
      expect(revision.changes).toEqual([
        {
          field: 'assignees',
          from: [sde.user._id.toString(), otherSde.user._id.toString()].sort(),
          to: [otherSde.user._id.toString()],
        },
      ]);

      const none = await patch(lead, incident, { assigneeEmails: [] });
      expect(none.body.data.assignees).toEqual([]);
    });

    it('writes no revision when only the order of assignees differs', async () => {
      await patch(lead, incident, { assigneeEmails: [sde.user.email, otherSde.user.email] });
      const res = await patch(lead, incident, { assigneeEmails: [otherSde.user.email, sde.user.email] });
      expect(res.status).toBe(200);
      expect(res.body.data.currentVersion).toBe(2);
    });

    it('keeps an assignee who was deactivated, but will not add one', async () => {
      await patch(lead, incident, { assigneeEmails: [otherSde.user.email] });
      await otherSde.user.set({ isActive: false }).save();

      const kept = await patch(lead, incident, { assigneeEmails: [otherSde.user.email, sde.user.email] });
      expect(kept.status).toBe(200);
      await patch(lead, incident, { assigneeEmails: [] });
      expect((await patch(lead, incident, { assigneeEmails: [otherSde.user.email] })).status).toBe(422);
    });

    it('stops an SDE assigning or changing severity (403)', async () => {
      expect((await patch(sde, incident, { assigneeEmails: [sde.user.email] })).status).toBe(403);
      const res = await patch(sde, incident, { severity: 'critical' });
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/Ask for it in a comment/);
    });

    it('lets an SDE edit only incidents they created or are assigned', async () => {
      expect((await patch(otherSde, incident, { title: 'Hijacked title' })).status).toBe(403);

      const byLead = (await create(lead, baseIncident(platform))).body.data;
      await patch(lead, byLead, { assigneeEmails: [sde.user.email, otherSde.user.email] });
      expect((await patch(sde, byLead, { title: 'First assignee edits' })).status).toBe(200);
      expect((await patch(otherSde, byLead, { title: 'Second assignee edits' })).status).toBe(200);
    });

    it('refuses Viewers (403) and outsiders (404)', async () => {
      expect((await patch(viewer, incident, { title: 'Viewer edit' })).status).toBe(403);
      expect((await patch(outsider, incident, { title: 'Outsider edit' })).status).toBe(404);
    });

    it('applies the role of the incident’s team when a user has two memberships', async () => {
      const paymentsIncident = (await create(outsider, baseIncident(payments))).body.data;

      // Team Lead on Platform: may assign there.
      expect((await patch(lead, incident, { assigneeEmails: [sde.user.email] })).status).toBe(200);
      // Only an SDE on Payments: may not assign or edit someone else's incident.
      expect((await patch(lead, paymentsIncident, { assigneeEmails: [lead.user.email] })).status).toBe(403);
      expect((await patch(lead, paymentsIncident, { title: 'Edited by SDE' })).status).toBe(403);
    });

    it('validates edited fields', async () => {
      const res = await patch(sde, incident, { title: 'ab', description: '' });
      expect(res.status).toBe(400);
      expect(res.body.errors.map((e) => e.field).sort()).toEqual(['description', 'title']);
    });

    it('never gives two simultaneous edits the same version number', async () => {
      const results = await Promise.all([
        patch(lead, incident, { title: 'First concurrent edit' }),
        patch(lead, incident, { title: 'Second concurrent edit' }),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const versions = (await IncidentRevision.find({ incident: incident._id })).map((r) => r.version);
      expect(versions.sort()).toEqual([1, 2]);
      expect((await Incident.findById(incident._id)).currentVersion).toBe(2);
    });
  });

  describe('DELETE /api/incidents/:id', () => {
    it('lets only an admin delete, removing its history', async () => {
      const incident = (await create(sde, baseIncident(platform))).body.data;
      const del = (actor) =>
        request(app).delete(`/api/incidents/${incident._id}`).set(auth(actor.token));

      expect((await del(lead)).status).toBe(403);
      expect((await del(manager)).status).toBe(403);
      expect((await del(admin)).status).toBe(200);

      expect(await Incident.exists({ _id: incident._id })).toBeNull();
      expect(await IncidentRevision.countDocuments({ incident: incident._id })).toBe(0);
      expect(await ActivityLog.countDocuments({ incident: incident._id })).toBe(0);
    });
  });
});
