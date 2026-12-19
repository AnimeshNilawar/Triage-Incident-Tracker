const request = require('supertest');
const app = require('../src/app');
const Membership = require('../src/models/Membership');
const ActivityLog = require('../src/models/ActivityLog');
const Incident = require('../src/models/Incident');
const IncidentRevision = require('../src/models/IncidentRevision');
const { createUser, createTeam, auth } = require('./helpers');

const roleOf = async (team, user) =>
  (await Membership.findOne({ team: team._id, user: user._id }))?.role ?? null;

const createIncident = (team, createdBy, assignees) =>
  Incident.create({
    title: 'Database failover',
    description: 'details',
    service: 'postgres',
    team: team._id,
    createdBy: createdBy.user._id,
    assignees: assignees.map((a) => a.user._id),
  });

const assigneesOf = async (incident) =>
  (await Incident.findById(incident._id)).assignees.map(String);

describe('teams', () => {
  let admin;
  let manager;
  let lead;
  let sde;
  let viewer;
  let outsider;
  let platform;

  beforeEach(async () => {
    admin = await createUser({ globalRole: 'admin' });
    manager = await createUser();
    lead = await createUser();
    sde = await createUser();
    viewer = await createUser();
    outsider = await createUser();
    platform = await createTeam('Platform', [
      [manager.user, 'manager'],
      [lead.user, 'team_lead'],
      [sde.user, 'sde'],
      [viewer.user, 'viewer'],
    ]);
  });

  describe('POST /api/teams', () => {
    it('lets an admin create a team with its first Team Lead', async () => {
      const res = await request(app)
        .post('/api/teams')
        .set(auth(admin.token))
        .send({ name: 'Payments', description: 'Card flows', teamLeadEmail: lead.user.email.toUpperCase() });

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ name: 'Payments', description: 'Card flows' });
      expect(res.body.data.memberVersion).toBeUndefined();
      expect(await roleOf(res.body.data, lead.user)).toBe('team_lead');

      const entry = await ActivityLog.findOne({ team: res.body.data._id });
      expect(entry).toMatchObject({ type: 'member_added', to: 'team_lead' });
      expect(entry.subject.toString()).toBe(lead.user._id.toString());
    });

    it('refuses non-admins, even managers', async () => {
      const res = await request(app)
        .post('/api/teams')
        .set(auth(manager.token))
        .send({ name: 'Payments', teamLeadEmail: lead.user.email });
      expect(res.status).toBe(403);
    });

    it('rejects a duplicate name regardless of case', async () => {
      const res = await request(app)
        .post('/api/teams')
        .set(auth(admin.token))
        .send({ name: 'platform', teamLeadEmail: lead.user.email });
      expect(res.status).toBe(409);
      expect(res.body.errors[0].field).toBe('name');
    });

    it('requires the Team Lead email to belong to an active account', async () => {
      const inactive = await createUser({ isActive: false });
      for (const teamLeadEmail of [inactive.user.email, 'nobody@example.com']) {
        const res = await request(app)
          .post('/api/teams')
          .set(auth(admin.token))
          .send({ name: 'Payments', teamLeadEmail });
        expect(res.status).toBe(422);
        expect(res.body.errors).toEqual([
          { field: 'teamLeadEmail', message: 'No active account uses this email' },
        ]);
      }
    });

    it('validates the body', async () => {
      const res = await request(app)
        .post('/api/teams')
        .set(auth(admin.token))
        .send({ name: 'P', teamLeadEmail: 'nope' });
      expect(res.status).toBe(400);
      expect(res.body.errors.map((e) => e.field).sort()).toEqual(['name', 'teamLeadEmail']);
    });
  });

  describe('GET /api/teams', () => {
    beforeEach(async () => {
      await createTeam('Payments', [[outsider.user, 'team_lead']]);
    });

    it('shows an admin every team', async () => {
      const res = await request(app).get('/api/teams').set(auth(admin.token));
      expect(res.body.data.map((t) => t.name)).toEqual(['Payments', 'Platform']);
    });

    it('shows a manager only the teams they belong to, with their role and member count', async () => {
      const res = await request(app).get('/api/teams').set(auth(manager.token));
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ name: 'Platform', myRole: 'manager', memberCount: 4 });
    });
  });

  describe('GET /api/teams/:id', () => {
    it('returns the members to a team member', async () => {
      const res = await request(app).get(`/api/teams/${platform._id}`).set(auth(viewer.token));
      expect(res.status).toBe(200);
      expect(res.body.data.myRole).toBe('viewer');
      expect(res.body.data.members).toHaveLength(4);
      expect(res.body.data.members[0].user).toHaveProperty('email');
    });

    it('answers 404 to someone outside the team', async () => {
      const res = await request(app).get(`/api/teams/${platform._id}`).set(auth(outsider.token));
      expect(res.status).toBe(404);
    });

    it('answers 400 for a malformed id', async () => {
      const res = await request(app).get('/api/teams/123').set(auth(admin.token));
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/teams/:id/members', () => {
    const add = (actor, user, role) =>
      request(app)
        .post(`/api/teams/${platform._id}/members`)
        .set(auth(actor.token))
        .send({ email: user.user.email, role });

    it('lets the Team Lead add a member and logs it', async () => {
      const res = await add(lead, outsider, 'sde');
      expect(res.status).toBe(201);
      expect(res.body.data.user.email).toBe(outsider.user.email);
      expect(await roleOf(platform, outsider.user)).toBe('sde');
      expect(await ActivityLog.countDocuments({ team: platform._id, type: 'member_added' })).toBe(1);
    });

    it('lets the Manager add a Team Lead', async () => {
      const res = await add(manager, outsider, 'team_lead');
      expect(res.status).toBe(201);
    });

    it('refuses an SDE (403) and an outsider (404)', async () => {
      expect((await add(sde, outsider, 'viewer')).status).toBe(403);
      const another = await createUser();
      expect((await add(outsider, another, 'viewer')).status).toBe(404);
    });

    it('keeps the Manager role for admins', async () => {
      expect((await add(lead, outsider, 'manager')).status).toBe(403);
      expect((await add(admin, outsider, 'manager')).status).toBe(201);
    });

    it('rejects someone who is already a member', async () => {
      const res = await add(lead, sde, 'viewer');
      expect(res.status).toBe(409);
      expect(res.body.errors[0].field).toBe('email');
    });

    it('finds the user by email regardless of case', async () => {
      const res = await request(app)
        .post(`/api/teams/${platform._id}/members`)
        .set(auth(lead.token))
        .send({ email: `  ${outsider.user.email.toUpperCase()} `, role: 'sde' });
      expect(res.status).toBe(201);
      expect(await roleOf(platform, outsider.user)).toBe('sde');
    });

    it('rejects an email with no active account', async () => {
      const inactive = await createUser({ isActive: false });
      for (const email of ['nobody@example.com', inactive.user.email]) {
        const res = await request(app)
          .post(`/api/teams/${platform._id}/members`)
          .set(auth(lead.token))
          .send({ email, role: 'sde' });
        expect(res.status).toBe(422);
        expect(res.body.errors).toEqual([{ field: 'email', message: 'No active account uses this email' }]);
      }
    });

    it('rejects a malformed email', async () => {
      const res = await request(app)
        .post(`/api/teams/${platform._id}/members`)
        .set(auth(lead.token))
        .send({ email: 'not-an-email', role: 'sde' });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].field).toBe('email');
    });

    it('rejects an unknown role', async () => {
      const res = await add(lead, outsider, 'owner');
      expect(res.status).toBe(400);
      expect(res.body.errors[0].field).toBe('role');
    });
  });

  describe('PATCH /api/teams/:id/members/:userId', () => {
    const change = (actor, user, role) =>
      request(app)
        .patch(`/api/teams/${platform._id}/members/${user.user._id}`)
        .set(auth(actor.token))
        .send({ role });

    it('changes a role and logs the from and to', async () => {
      const res = await change(lead, sde, 'viewer');
      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe('viewer');

      const entry = await ActivityLog.findOne({ type: 'member_role_changed' });
      expect(entry).toMatchObject({ from: 'sde', to: 'viewer' });
    });

    it('unassigns someone who becomes a Viewer, but not on other role changes', async () => {
      const incident = await createIncident(platform, lead, [sde, lead]);

      await change(lead, sde, 'team_lead');
      expect(await assigneesOf(incident)).toHaveLength(2);

      await change(lead, sde, 'viewer');
      expect(await assigneesOf(incident)).toEqual([lead.user._id.toString()]);
    });

    it('refuses to demote the last Team Lead', async () => {
      const res = await change(lead, lead, 'sde');
      expect(res.status).toBe(422);
      expect(res.body.message).toBe('A team must always have at least one Team Lead');
      expect(await roleOf(platform, lead.user)).toBe('team_lead');
    });

    it('allows demoting a Team Lead when another one remains', async () => {
      await change(lead, sde, 'team_lead');
      const res = await change(lead, lead, 'sde');
      expect(res.status).toBe(200);
    });

    it('does not let a Team Lead change a Manager', async () => {
      const res = await change(lead, manager, 'sde');
      expect(res.status).toBe(403);
    });

    it('answers 404 for someone who is not a member', async () => {
      const res = await change(lead, outsider, 'sde');
      expect(res.status).toBe(404);
    });

    it('never leaves a team without a Team Lead under concurrent demotions', async () => {
      await change(admin, sde, 'team_lead');

      const results = await Promise.all([change(admin, lead, 'sde'), change(admin, sde, 'sde')]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 422]);
      expect(await Membership.countDocuments({ team: platform._id, role: 'team_lead' })).toBe(1);
    });
  });

  describe('DELETE /api/teams/:id/members/:userId', () => {
    const remove = (actor, user) =>
      request(app)
        .delete(`/api/teams/${platform._id}/members/${user.user._id}`)
        .set(auth(actor.token));

    it('removes a member and logs it', async () => {
      const res = await remove(lead, viewer);
      expect(res.status).toBe(200);
      expect(await roleOf(platform, viewer.user)).toBeNull();

      const entry = await ActivityLog.findOne({ type: 'member_removed' });
      expect(entry).toMatchObject({ from: 'viewer' });
    });

    it('unassigns the member from that team’s incidents only, with a revision', async () => {
      const payments = await createTeam('Payments', [[sde.user, 'sde']]);
      const here = await createIncident(platform, lead, [sde, lead]);
      const elsewhere = await createIncident(payments, sde, [sde]);

      expect((await remove(lead, sde)).status).toBe(200);

      expect(await assigneesOf(here)).toEqual([lead.user._id.toString()]);
      expect(await assigneesOf(elsewhere)).toEqual([sde.user._id.toString()]);
      const revision = await IncidentRevision.findOne({ incident: here._id, version: 2 });
      expect(revision.message).toBe('Unassigned: left the team');
      expect(revision.snapshot.assignees).toEqual([lead.user._id.toString()]);
      expect(await ActivityLog.countDocuments({ incident: here._id, type: 'assigned' })).toBe(1);
    });

    it('refuses to remove the last Team Lead', async () => {
      const res = await remove(admin, lead);
      expect(res.status).toBe(422);
    });

    it('lets only admins remove a Manager', async () => {
      expect((await remove(lead, manager)).status).toBe(403);
      expect((await remove(admin, manager)).status).toBe(200);
    });

    it('refuses an SDE', async () => {
      expect((await remove(sde, viewer)).status).toBe(403);
    });
  });

  describe('GET /api/auth/me', () => {
    it('lists the user’s teams and roles', async () => {
      const payments = await createTeam('Payments', [[manager.user, 'sde']]);
      const res = await request(app).get('/api/auth/me').set(auth(manager.token));

      expect(res.body.data.memberships).toEqual([
        { team: { _id: platform._id.toString(), name: 'Platform' }, role: 'manager' },
        { team: { _id: payments._id.toString(), name: 'Payments' }, role: 'sde' },
      ]);
    });
  });
});
