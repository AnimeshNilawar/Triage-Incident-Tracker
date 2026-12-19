const express = require('express');
const request = require('supertest');
const app = require('../src/app');
const validate = require('../src/middleware/validate');
const errorHandler = require('../src/middleware/errorHandler');
const { idParams } = require('../src/validators/common');
const { UnprocessableError } = require('../src/utils/AppError');

describe('app basics', () => {
  it('answers the health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('returns 404 in the standard error format for unknown routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Route not found/);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: 'Malformed JSON in request body' });
  });

  it('trusts no proxy unless told how many there are', () => {
    expect(app.get('trust proxy')).toBe(0);
    process.env.TRUST_PROXY = '1';
    jest.isolateModules(() => {
      expect(require('../src/app').get('trust proxy')).toBe(1);
    });
    delete process.env.TRUST_PROXY;
  });

  it('sets security headers', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('validate middleware and error handler', () => {
  const testApp = express();
  testApp.use(express.json());
  testApp.get('/items/:id', validate({ params: idParams }), (req, res) => {
    res.json({ success: true, data: { id: req.params.id } });
  });
  testApp.get('/rule', () => {
    throw new UnprocessableError('Invalid status move');
  });
  testApp.get('/boom', () => {
    throw new Error('secret internal detail');
  });
  testApp.use(errorHandler);

  it('rejects a malformed ObjectId with 400 and field errors', async () => {
    const res = await request(testApp).get('/items/not-an-id');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      message: 'Validation failed',
      errors: [{ field: 'id', message: 'Must be a valid id' }],
    });
  });

  it('passes a valid ObjectId through', async () => {
    const res = await request(testApp).get('/items/507f1f77bcf86cd799439011');
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('507f1f77bcf86cd799439011');
  });

  it('uses the status of an AppError', async () => {
    const res = await request(testApp).get('/rule');
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ success: false, message: 'Invalid status move' });
  });

  it('hides the details of unexpected errors', async () => {
    const res = await request(testApp).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: 'Something went wrong' });
  });
});
