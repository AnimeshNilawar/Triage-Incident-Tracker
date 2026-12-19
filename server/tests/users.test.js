const request = require('supertest');
const app = require('../src/app');
const { createUser, createTeam, auth } = require('./helpers');

describe('PATCH /api/users/:id', () => {
  let admin;
  let member;
  const patch = (actor, user, path, body) =>
    request(app)
      .patch(`/api/users/${user.user?._id ?? user}/${path}`)
      .set(auth(actor.token))
      .send(body);

  beforeEach(async () => {
    admin = await createUser({ name: 'Ada', globalRole: 'admin' });
    member = await createUser({ name: 'Rahul' });
  });

  it('lets an admin change a global role and logs it', async () => {
    const res = await patch(admin, member, 'role', { globalRole: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data.globalRole).toBe('admin');
    expect(res.body.data).not.toHaveProperty('passwordHash');

    const dashboard = await request(app).get('/api/dashboard').set(auth(member.token));
    expect(dashboard.body.data.role).toBe('admin');
    expect(dashboard.body.data.widgets.roleChanges[0].text).toBe(
      'Ada changed Rahul’s global role from Member to Admin'
    );
  });

  it('signs a deactivated user out at once, and lets them back in later', async () => {
    const login = () =>
      request(app)
        .post('/api/auth/login')
        .send({ email: member.user.email, password: member.password });

    expect((await patch(admin, member, 'status', { isActive: false })).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(auth(member.token))).status).toBe(401);
    expect((await login()).status).toBe(403);

    await patch(admin, member, 'status', { isActive: true });
    expect((await login()).status).toBe(200);
  });

  it('refuses non-admins, changes to your own account and bad input', async () => {
    expect((await patch(member, admin, 'role', { globalRole: 'member' })).status).toBe(403);
    expect((await patch(member, member, 'role', { globalRole: 'admin' })).status).toBe(403);
    expect((await patch(admin, admin, 'role', { globalRole: 'member' })).status).toBe(422);
    expect((await patch(admin, admin, 'status', { isActive: false })).status).toBe(422);
    expect((await patch(admin, member, 'role', { globalRole: 'manager' })).status).toBe(400);
    expect((await patch(admin, member, 'status', { isActive: 'no' })).status).toBe(400);
    expect((await patch(admin, 'f'.repeat(24), 'status', { isActive: false })).status).toBe(404);
  });
});

describe('GET /api/users', () => {
  let admin;
  let member;

  beforeEach(async () => {
    admin = await createUser({ name: 'Ada Admin', globalRole: 'admin' });
    member = await createUser({ name: 'Priya Sharma' });
    const teammate = await createUser({ name: 'Rahul Verma' });
    const formerTeammate = await createUser({ name: 'Old Account', isActive: false });
    await createUser({ name: 'Stranger Danger' });
    await createTeam('Platform', [
      [member.user, 'team_lead'],
      [teammate.user, 'sde'],
      [formerTeammate.user, 'sde'],
    ]);
  });

  it('gives a member only the active people on their teams, by name and email', async () => {
    const res = await request(app).get('/api/users').set(auth(member.token));

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(2);
    expect(res.body.data.items.map((u) => u.name)).toEqual(['Priya Sharma', 'Rahul Verma']);
    expect(Object.keys(res.body.data.items[0]).sort()).toEqual(['_id', 'email', 'name']);
  });

  it('gives a new account with no team nobody but themselves', async () => {
    const newcomer = await createUser({ name: 'New Person' });
    const res = await request(app).get('/api/users').set(auth(newcomer.token));
    expect(res.body.data.items.map((u) => u.name)).toEqual(['New Person']);
  });

  it('gives an admin every account with its role and status', async () => {
    const res = await request(app).get('/api/users').set(auth(admin.token));

    expect(res.body.data.total).toBe(5);
    expect(res.body.data.items[0]).toHaveProperty('globalRole');
    expect(res.body.data.items[0]).toHaveProperty('isActive');
  });

  it('searches by name or email, treating the query literally', async () => {
    const byName = await request(app).get('/api/users?q=rahul').set(auth(member.token));
    expect(byName.body.data.items.map((u) => u.name)).toEqual(['Rahul Verma']);

    const outsideTeam = await request(app).get('/api/users?q=stranger').set(auth(member.token));
    expect(outsideTeam.body.data.total).toBe(0);

    const special = await request(app).get('/api/users?q=.*').set(auth(admin.token));
    expect(special.body.data.total).toBe(0);
  });

  it('paginates', async () => {
    const res = await request(app).get('/api/users?limit=2&page=2').set(auth(admin.token));
    expect(res.body.data).toMatchObject({ page: 2, limit: 2, total: 5 });
    expect(res.body.data.items).toHaveLength(2);
  });

  it('rejects a bad limit and requires authentication', async () => {
    expect((await request(app).get('/api/users?limit=500').set(auth(member.token))).status).toBe(400);
    expect((await request(app).get('/api/users')).status).toBe(401);
  });
});
