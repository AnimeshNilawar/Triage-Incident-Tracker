const request = require('supertest');
const app = require('../src/app');
const ActivityLog = require('../src/models/ActivityLog');
const IncidentRevision = require('../src/models/IncidentRevision');
const { createUser, createTeam, auth } = require('./helpers');

describe('history', () => {
  let lead;
  let sde;
  let viewer;
  let outsider;
  let incident;

  const url = (path = '') => `/api/incidents/${incident._id}${path}`;
  const get = (actor, path) => request(app).get(url(path)).set(auth(actor.token));
  const post = (actor, path, body = {}) => request(app).post(url(path)).set(auth(actor.token)).send(body);
  const patch = async (body) => {
    const res = await request(app).patch(url()).set(auth(lead.token)).send(body);
    expect(res.status).toBe(200);
    return res;
  };

  // v1 created, v2 title and description, v3 assigned, v4 severity.
  beforeEach(async () => {
    lead = await createUser({ name: 'Priya' });
    sde = await createUser({ name: 'Rahul' });
    viewer = await createUser({ name: 'Vikram' });
    outsider = await createUser();
    const team = await createTeam('Platform', [
      [lead.user, 'team_lead'],
      [sde.user, 'sde'],
      [viewer.user, 'viewer'],
    ]);
    const created = await request(app)
      .post('/api/incidents')
      .set(auth(lead.token))
      .send({
        title: 'Database down',
        description: 'line one\nline two\n',
        service: 'postgres',
        severity: 'high',
        team: team._id.toString(),
      });
    incident = created.body.data;
    await patch({ title: 'Database failover', description: 'line one\nline 2\n', message: 'Clearer title' });
    await patch({ assigneeEmails: [sde.user.email] });
    await patch({ severity: 'critical' });
  });

  it('lists versions newest first with a summary, author and message', async () => {
    const first = (await get(viewer, '/history?limit=3')).body.data;
    expect(first.items.map((r) => [r.version, r.summary])).toEqual([
      [4, 'Changed severity'],
      [3, 'Changed assignees'],
      [2, 'Changed title, description'],
    ]);
    expect(first.items[2]).toMatchObject({ message: 'Clearer title', author: { name: 'Priya' } });
    expect(first.items[0]).not.toHaveProperty('snapshot');

    const rest = (await get(viewer, `/history?limit=3&before=${first.nextCursor}`)).body.data;
    expect(rest.items.map((r) => r.summary)).toEqual(['Created the incident']);
    expect(rest.nextCursor).toBeNull();
  });

  it('shows one version with names instead of ids', async () => {
    const { snapshot } = (await get(viewer, '/history/3')).body.data;
    expect(snapshot).toMatchObject({
      title: 'Database failover',
      severity: 'high',
      team: 'Platform',
      assignees: ['Rahul'],
    });
    expect((await get(viewer, '/history/9')).status).toBe(404);
    expect((await get(viewer, '/history/abc')).status).toBe(400);
    expect((await get(outsider, '/history/1')).status).toBe(404);
    expect((await get(outsider, '/history')).status).toBe(404);
  });

  it('compares any two versions, with line changes for long text', async () => {
    const { changes } = (await get(viewer, '/diff?from=1&to=3')).body.data;
    expect(changes.map((c) => c.field)).toEqual(['title', 'description', 'assignees']);
    expect(changes[0]).toEqual({ field: 'title', from: 'Database down', to: 'Database failover' });
    expect(changes[1].lines).toEqual([
      { type: 'same', text: 'line one\n' },
      { type: 'removed', text: 'line two\n' },
      { type: 'added', text: 'line 2\n' },
    ]);
    expect(changes[2]).toEqual({ field: 'assignees', from: [], to: ['Rahul'] });

    expect((await get(viewer, '/diff?from=1')).status).toBe(400);
    expect((await get(viewer, '/diff?from=1&to=9')).status).toBe(404);
    expect((await get(outsider, '/diff?from=1&to=2')).status).toBe(404);
  });

  describe('revert', () => {
    it('writes a new version with the old content and deletes nothing', async () => {
      const res = await post(lead, '/revert/1', { message: 'Wrong incident' });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        title: 'Database down',
        severity: 'high',
        assignees: [],
        currentVersion: 5,
      });
      const revisions = await IncidentRevision.find({ incident: incident._id }).sort({ version: 1 });
      expect(revisions.map((r) => r.version)).toEqual([1, 2, 3, 4, 5]);
      expect(revisions[4]).toMatchObject({ revertedFrom: 1, message: 'Wrong incident' });
      expect(revisions[4].snapshot).toEqual(revisions[0].snapshot);

      const entry = (await get(viewer, '/activity')).body.data.items[0];
      expect(entry).toMatchObject({ text: 'Priya reverted the incident to version 1', note: 'Wrong incident' });
      expect(await ActivityLog.countDocuments({ incident: incident._id, type: 'reverted' })).toBe(1);
      expect((await get(viewer, '/history')).body.data.items[0].summary).toBe('Reverted to version 1');
    });

    it('is for leads and above, and refuses a version that changes nothing', async () => {
      expect((await post(sde, '/revert/1')).status).toBe(403);
      expect((await post(viewer, '/revert/1')).status).toBe(403);
      expect((await post(outsider, '/revert/1')).status).toBe(404);
      expect((await post(lead, '/revert/4')).status).toBe(422);
      expect((await post(lead, '/revert/9')).status).toBe(404);
      expect(await IncidentRevision.countDocuments({ incident: incident._id })).toBe(4);
    });

    it('leaves the status, approval and required root cause alone', async () => {
      await post(sde, '/investigate');
      await post(sde, '/propose-resolution', { rootCause: 'Disk full' });
      await post(lead, '/approve-resolution');

      const res = await post(lead, '/revert/1');
      expect(res.body.data).toMatchObject({ title: 'Database down', status: 'resolved', rootCause: 'Disk full' });
      expect(res.body.data.resolvedBy.name).toBe('Priya');
    });

    it('leaves out earlier assignees who can no longer be assigned', async () => {
      await patch({ assigneeEmails: [] });
      await sde.user.set({ isActive: false }).save();
      const res = await post(lead, '/revert/3');
      expect(res.status).toBe(200);
      expect(res.body.data.assignees).toEqual([]);
    });
  });
});
