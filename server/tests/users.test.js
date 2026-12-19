const request = require('supertest');
const app = require('../src/app');
const { createUser, auth } = require('./helpers');

describe('GET /api/users', () => {
  let admin;
  let member;

  beforeEach(async () => {
    admin = await createUser({ name: 'Ada Admin', globalRole: 'admin' });
    member = await createUser({ name: 'Priya Sharma' });
    await createUser({ name: 'Rahul Verma' });
    await createUser({ name: 'Old Account', isActive: false });
  });

  it('gives a member active users with name and email only', async () => {
    const res = await request(app).get('/api/users').set(auth(member.token));

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(3);
    expect(res.body.data.items.map((u) => u.name)).toEqual(['Ada Admin', 'Priya Sharma', 'Rahul Verma']);
    expect(Object.keys(res.body.data.items[0]).sort()).toEqual(['_id', 'email', 'name']);
  });

  it('gives an admin every account with its role and status', async () => {
    const res = await request(app).get('/api/users').set(auth(admin.token));

    expect(res.body.data.total).toBe(4);
    expect(res.body.data.items[0]).toHaveProperty('globalRole');
    expect(res.body.data.items[0]).toHaveProperty('isActive');
  });

  it('searches by name or email, treating the query literally', async () => {
    const byName = await request(app).get('/api/users?q=priya').set(auth(member.token));
    expect(byName.body.data.items.map((u) => u.name)).toEqual(['Priya Sharma']);

    const special = await request(app).get('/api/users?q=.*').set(auth(member.token));
    expect(special.body.data.total).toBe(0);
  });

  it('paginates', async () => {
    const res = await request(app).get('/api/users?limit=2&page=2').set(auth(member.token));
    expect(res.body.data).toMatchObject({ page: 2, limit: 2, total: 3 });
    expect(res.body.data.items).toHaveLength(1);
  });

  it('rejects a bad limit and requires authentication', async () => {
    expect((await request(app).get('/api/users?limit=500').set(auth(member.token))).status).toBe(400);
    expect((await request(app).get('/api/users')).status).toBe(401);
  });
});
