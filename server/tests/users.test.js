const request = require('supertest');
const app = require('../src/app');
const { createUser, createTeam, auth } = require('./helpers');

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
