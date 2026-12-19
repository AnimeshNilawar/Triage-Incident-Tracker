const request = require('supertest');
const app = require('../src/app');
const ActivityLog = require('../src/models/ActivityLog');
const Comment = require('../src/models/Comment');
const Incident = require('../src/models/Incident');
const IncidentRevision = require('../src/models/IncidentRevision');
const { STATUSES } = require('../src/models/Incident');
const { TRANSITIONS } = require('../src/services/incidentWorkflow');
const { createUser, createTeam, auth } = require('./helpers');

const PATHS = {
  investigate: 'investigate',
  propose: 'propose-resolution',
  approve: 'approve-resolution',
  reject: 'reject-resolution',
  close: 'close',
  reopen: 'reopen',
};
const BODIES = { propose: { rootCause: 'Pool exhausted' }, reject: { reason: 'Not the cause' } };

describe('workflow, comments and timeline', () => {
  let admin;
  let manager;
  let lead;
  let sde;
  let reporter;
  let viewer;
  let outsider;
  let team;

  beforeEach(async () => {
    admin = await createUser({ globalRole: 'admin', name: 'Asha' });
    manager = await createUser({ name: 'Meera' });
    lead = await createUser({ name: 'Priya' });
    sde = await createUser({ name: 'Rahul' });
    reporter = await createUser({ name: 'Arpit' });
    viewer = await createUser({ name: 'Vikram' });
    outsider = await createUser({ name: 'Omar' });
    team = await createTeam('Platform', [
      [manager.user, 'manager'],
      [lead.user, 'team_lead'],
      [sde.user, 'sde'],
      [reporter.user, 'sde'],
      [viewer.user, 'viewer'],
    ]);
  });

  // Reported by one SDE and assigned to the other.
  const incidentAt = (status) =>
    Incident.create({
      title: 'Database failover',
      description: 'details',
      service: 'postgres',
      status,
      team: team._id,
      createdBy: reporter.user._id,
      assignees: [sde.user._id],
    });
  const post = (actor, incident, path, body = {}) =>
    request(app).post(`/api/incidents/${incident._id}/${path}`).set(auth(actor.token)).send(body);
  const move = (actor, incident, action, body = BODIES[action]) =>
    post(actor, incident, PATHS[action], body);
  const get = (actor, incident, path) =>
    request(app).get(`/api/incidents/${incident._id}/${path}`).set(auth(actor.token));

  describe('status moves', () => {
    for (const [action, { from, to }] of Object.entries(TRANSITIONS)) {
      it.each(STATUSES)(`${action} from %s`, async (status) => {
        const incident = await incidentAt(status);
        const res = await move(lead, incident, action);

        if (from.includes(status)) {
          expect(res.status).toBe(200);
          expect(res.body.data.status).toBe(to);
          expect(res.body.data.currentVersion).toBe(2);
        } else {
          expect(res.status).toBe(422);
          expect((await Incident.findById(incident._id)).status).toBe(status);
          expect(await IncidentRevision.countDocuments({ incident: incident._id })).toBe(0);
        }
      });
    }

    it('lets an assigned SDE investigate and propose, but not one who only reported it', async () => {
      const open = await incidentAt('open');
      expect((await move(reporter, open, 'investigate')).status).toBe(403);
      expect((await move(sde, open, 'investigate')).status).toBe(200);
      expect((await move(reporter, open, 'propose')).status).toBe(403);
      expect((await move(sde, open, 'propose')).status).toBe(200);
    });

    it('keeps approve, reject, close and reopen for leads and above', async () => {
      const proposed = await incidentAt('resolution_proposed');
      const resolved = await incidentAt('resolved');
      for (const actor of [sde, viewer]) {
        expect((await move(actor, proposed, 'approve')).status).toBe(403);
        expect((await move(actor, proposed, 'reject')).status).toBe(403);
        expect((await move(actor, resolved, 'close')).status).toBe(403);
        expect((await move(actor, resolved, 'reopen')).status).toBe(403);
      }
      expect((await move(outsider, proposed, 'approve')).status).toBe(404);
      expect((await move(manager, proposed, 'approve')).status).toBe(200);
      expect((await move(admin, resolved, 'close')).status).toBe(200);
    });

    it('requires a root cause to propose and a reason to reject', async () => {
      const investigating = await incidentAt('investigating');
      const propose = await move(sde, investigating, 'propose', { rootCause: '  ' });
      expect(propose.status).toBe(400);
      expect(propose.body.errors[0].field).toBe('rootCause');

      const proposed = await incidentAt('resolution_proposed');
      const reject = await move(lead, proposed, 'reject', {});
      expect(reject.status).toBe(400);
      expect(reject.body.errors[0].field).toBe('reason');
    });

    it('records the proposal, approver and resolved time, and clears them on reopen', async () => {
      const incident = await incidentAt('investigating');
      const proposed = await move(sde, incident, 'propose', {
        rootCause: 'Pool exhausted',
        resolutionNotes: 'Raised the limit',
      });
      expect(proposed.body.data).toMatchObject({
        rootCause: 'Pool exhausted',
        resolutionNotes: 'Raised the limit',
        resolvedAt: null,
      });
      const revision = await IncidentRevision.findOne({ incident: incident._id, version: 2 });
      expect(revision.changes.map((c) => c.field)).toEqual(['status', 'rootCause', 'resolutionNotes']);

      const approved = await move(lead, incident, 'approve');
      expect(approved.body.data.resolvedBy.name).toBe('Priya');
      expect(approved.body.data.resolvedAt).toEqual(expect.any(String));

      const reopened = await move(lead, incident, 'reopen', { reason: 'Happened again' });
      expect(reopened.body.data).toMatchObject({
        status: 'open',
        resolvedAt: null,
        resolvedBy: null,
        rootCause: 'Pool exhausted',
      });
    });

    it('lets only one of two simultaneous decisions through', async () => {
      const incident = await incidentAt('resolution_proposed');
      const results = await Promise.all([move(lead, incident, 'approve'), move(manager, incident, 'reject')]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses[0]).toBe(200);
      expect([409, 422]).toContain(statuses[1]);
      expect((await Incident.findById(incident._id)).currentVersion).toBe(2);
    });
  });

  describe('escalation', () => {
    const critical = async (overrides = {}) => {
      const incident = await incidentAt('investigating');
      return incident.set({ severity: 'critical', ...overrides }).save();
    };
    const escalate = (actor, incident, to = manager) =>
      post(actor, incident, 'escalate', { managerEmail: to.user.email, reason: 'Need help' });

    it('lets SDEs and leads escalate to a Manager of the team, without a revision', async () => {
      const incident = await critical();
      const res = await escalate(reporter, incident);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ escalatedTo: { name: 'Meera' }, currentVersion: 1 });
      const [entry] = (await get(viewer, incident, 'activity')).body.data.items;
      expect(entry).toMatchObject({ text: 'Arpit escalated the incident to Meera', note: 'Need help' });

      expect((await escalate(lead, incident)).status).toBe(422); // already escalated to them
    });

    it('refuses other roles, other people and incidents that are not critical and open', async () => {
      const incident = await critical();
      expect((await escalate(viewer, incident)).status).toBe(403);
      expect((await escalate(manager, incident)).status).toBe(403);
      expect((await escalate(outsider, incident)).status).toBe(404);
      const toLead = await escalate(sde, incident, lead);
      expect(toLead.status).toBe(422);
      expect(toLead.body.errors[0].field).toBe('managerEmail');

      expect((await escalate(sde, await critical({ severity: 'high' }))).status).toBe(422);
      expect((await escalate(sde, await critical({ status: 'resolved' }))).status).toBe(422);
    });

    it('is withdrawn when the Manager leaves or changes role', async () => {
      const incident = await critical();
      const member = `/api/teams/${team._id}/members/${manager.user._id}`;
      await escalate(sde, incident);
      await request(app).patch(member).set(auth(admin.token)).send({ role: 'sde' });
      expect((await Incident.findById(incident._id)).escalatedTo).toBeNull();

      await request(app).patch(member).set(auth(admin.token)).send({ role: 'manager' });
      expect((await escalate(sde, incident)).status).toBe(200);
      await request(app).delete(member).set(auth(admin.token));
      expect((await Incident.findById(incident._id)).escalatedTo).toBeNull();
    });
  });

  describe('comments', () => {
    it('lets anyone but a Viewer comment, and everyone on the team read', async () => {
      const incident = await incidentAt('open');
      const added = await post(reporter, incident, 'comments', { body: '  Seen in EU too ' });
      expect(added.status).toBe(201);
      expect(added.body.data).toMatchObject({ body: 'Seen in EU too', author: { name: 'Arpit' } });

      expect((await post(viewer, incident, 'comments', { body: 'Hi' })).status).toBe(403);
      expect((await post(outsider, incident, 'comments', { body: 'Hi' })).status).toBe(404);
      expect((await post(sde, incident, 'comments', { body: ' ' })).status).toBe(400);

      expect((await get(viewer, incident, 'comments')).body.data.items).toHaveLength(1);
      expect((await get(outsider, incident, 'comments')).status).toBe(404);
      expect((await Incident.findById(incident._id)).currentVersion).toBe(1);
    });

    it('pages newest first without repeating items when new ones arrive', async () => {
      const incident = await incidentAt('open');
      for (const body of ['one', 'two', 'three']) await post(sde, incident, 'comments', { body });

      const first = (await get(sde, incident, 'comments?limit=2')).body.data;
      expect(first.items.map((c) => c.body)).toEqual(['three', 'two']);
      await post(sde, incident, 'comments', { body: 'four' });
      const second = (await get(sde, incident, `comments?limit=2&before=${first.nextCursor}`)).body.data;
      expect(second.items.map((c) => c.body)).toEqual(['one']);
      expect(second.nextCursor).toBeNull();
    });

    it('are deleted with the incident', async () => {
      const incident = await incidentAt('open');
      await post(sde, incident, 'comments', { body: 'Looking' });
      await request(app).delete(`/api/incidents/${incident._id}`).set(auth(admin.token));
      expect(await Comment.countDocuments()).toBe(0);
    });
  });

  describe('timeline', () => {
    it('tells the story in readable sentences, newest first', async () => {
      const created = await request(app)
        .post('/api/incidents')
        .set(auth(lead.token))
        .send({
          title: 'Database failover',
          description: 'details',
          service: 'postgres',
          severity: 'high',
          team: team._id.toString(),
        });
      const incident = created.body.data;
      const patch = (body) =>
        request(app).patch(`/api/incidents/${incident._id}`).set(auth(lead.token)).send(body);
      await patch({ assigneeEmails: [sde.user.email, reporter.user.email] });
      await patch({ assigneeEmails: [manager.user.email, sde.user.email] });
      await patch({ severity: 'critical', message: 'Customers affected' });
      await patch({ description: 'more details' });
      await post(sde, incident, 'comments', { body: 'Looking' });
      await move(sde, incident, 'investigate');
      await move(sde, incident, 'propose');
      await move(lead, incident, 'reject', { reason: 'Please check the replica' });

      const { items } = (await get(viewer, incident, 'activity')).body.data;
      const texts = items.map((i) => i.text);
      expect(texts).toEqual([
        'Priya moved status from Resolution proposed to Investigating',
        'Rahul updated the root cause',
        'Rahul moved status from Investigating to Resolution proposed',
        'Rahul moved status from Open to Investigating',
        'Rahul added a comment',
        'Priya updated the description',
        'Priya changed severity from High to Critical',
        'Priya assigned Meera and unassigned Arpit',
        expect.stringMatching(/^Priya assigned (Rahul and Arpit|Arpit and Rahul)$/),
        'Priya created the incident',
      ]);
      expect(items[0].note).toBe('Please check the replica');
      expect(items[6].note).toBe('Customers affected');
      expect(await ActivityLog.countDocuments({ incident: incident._id })).toBe(10);
      expect((await get(outsider, incident, 'activity')).status).toBe(404);
    });
  });
});
