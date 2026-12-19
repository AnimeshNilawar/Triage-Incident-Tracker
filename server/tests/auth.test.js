const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/User');
const { createUser, auth } = require('./helpers');

const validRegistration = {
  name: 'Priya Sharma',
  email: 'Priya@Example.com',
  password: 'correct-horse',
};

describe('POST /api/auth/register', () => {
  it('creates an account and returns a token without the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(validRegistration);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({
      name: 'Priya Sharma',
      email: 'priya@example.com',
      globalRole: 'member',
      isActive: true,
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('stores a bcrypt hash, never the plain password', async () => {
    await request(app).post('/api/auth/register').send(validRegistration);
    const stored = await User.findOne({ email: 'priya@example.com' }).select('+passwordHash');
    expect(stored.passwordHash).not.toBe(validRegistration.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('rejects a duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send(validRegistration);
    const res = await request(app).post('/api/auth/register').send(validRegistration);

    expect(res.status).toBe(409);
    expect(res.body.errors).toEqual([{ field: 'email', message: 'Email is already registered' }]);
  });

  it('returns 400 with field errors for invalid input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'P', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation failed');
    const fields = res.body.errors.map((e) => e.field).sort();
    expect(fields).toEqual(['email', 'name', 'password']);
  });

  it('rejects a password over 72 bytes even when under 72 characters', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validRegistration, password: '🔒'.repeat(20) });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([{ field: 'password', message: 'Password is too long' }]);
  });

  it('does not let a client register as admin', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validRegistration, globalRole: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.globalRole).toBe('member');
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for the right password', async () => {
    const { user, password } = await createUser({ email: 'sam@example.com' });
    const res = await request(app).post('/api/auth/login').send({ email: 'SAM@example.com', password });

    expect(res.status).toBe(200);
    expect(jwt.decode(res.body.data.token).sub).toBe(user._id.toString());
  });

  it('returns 401 for a wrong password', async () => {
    await createUser({ email: 'sam@example.com' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'sam@example.com', password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Invalid email or password' });
  });

  it('returns the same 401 for an unknown email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever1' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('refuses a deactivated user', async () => {
    const { password } = await createUser({ email: 'gone@example.com', isActive: false });
    const res = await request(app).post('/api/auth/login').send({ email: 'gone@example.com', password });

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('This account has been deactivated');
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user and memberships', async () => {
    const { user, token } = await createUser();
    const res = await request(app).get('/api/auth/me').set(auth(token));

    expect(res.status).toBe(200);
    expect(res.body.data.user._id).toBe(user._id.toString());
    expect(res.body.data.memberships).toEqual([]);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication required');
  });

  it('returns 401 for an expired token', async () => {
    const { user } = await createUser();
    const expired = jwt.sign(
      { sub: user._id.toString(), exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET
    );
    const res = await request(app).get('/api/auth/me').set(auth(expired));

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });

  it('returns 401 for a token signed with another secret', async () => {
    const { user } = await createUser();
    const forged = jwt.sign({ sub: user._id.toString() }, 'not-the-secret');
    const res = await request(app).get('/api/auth/me').set(auth(forged));

    expect(res.status).toBe(401);
  });

  it('returns 401 for a token signed with a different algorithm', async () => {
    const { user } = await createUser();
    const hs512 = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { algorithm: 'HS512' });
    const res = await request(app).get('/api/auth/me').set(auth(hs512));

    expect(res.status).toBe(401);
  });

  it('returns 401 once the user is deactivated', async () => {
    const { user, token } = await createUser();
    await User.updateOne({ _id: user._id }, { isActive: false });
    const res = await request(app).get('/api/auth/me').set(auth(token));

    expect(res.status).toBe(401);
  });
});
