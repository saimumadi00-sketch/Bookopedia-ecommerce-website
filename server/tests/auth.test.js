// FILE: server/tests/auth.test.js — Jest + supertest tests for the legacy /api/auth endpoints: register, login, /me,
//   rate limiting, and the forgot/reset password flow (reading the email from mailer's test outbox).
// Design pattern: HTTP-level integration tests against the real Express app and a throwaway MySQL (globalSetup.js).
// supertest sends HTTP requests to the app in memory (no real port needed).
const request = require('supertest');
// The Express app under test.
const app = require('../src/app');
// Database pool (closed after the tests).
const pool = require('../src/db/pool');
const { outbox } = require('../src/services/mailer');

afterAll(() => pool.end());

const reader = { name: 'Nusrat Jahan', email: 'Nusrat@Example.com', password: 'boimela2026' };

describe('register and sign in', () => {
  let token;

  test('registers a customer and returns a token without the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(reader).expect(201);
    token = res.body.token;
    expect(token).toEqual(expect.any(String));
    expect(res.body.user).toEqual(expect.objectContaining({ email: 'nusrat@example.com', role: 'Customer' }));
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  test('refuses a duplicate email, whatever its case', async () => {
    await request(app).post('/api/auth/register').send({ ...reader, email: 'NUSRAT@example.com' }).expect(409);
  });

  test('refuses a weak password and a bad email with field messages', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'X', email: 'nope', password: 'short' })
      .expect(400);
    expect([...new Set(res.body.details.map((d) => d.field))].sort()).toEqual(['email', 'password']);
  });

  test('signs in with the right password only', async () => {
    await request(app).post('/api/auth/login').send({ email: reader.email, password: reader.password }).expect(200);
    const bad = await request(app).post('/api/auth/login').send({ email: reader.email, password: 'wrongpass1' }).expect(401);
    expect(bad.body.error).toBe('Email or password is incorrect');
    await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'whatever1' }).expect(401);
  });

  test('GET /me needs a valid token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(res.body.user.name).toBe('Nusrat Jahan');
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer forged').expect(401);
  });
});

describe('password recovery', () => {
  const tokenFrom = (mail) => new URL(mail.text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');

  test('answers the same for unknown emails and sends nothing', async () => {
    outbox.length = 0;
    await request(app).post('/api/auth/forgot-password').send({ email: 'ghost@example.com' }).expect(200);
    expect(outbox).toHaveLength(0);
  });

  test('emails a one-time link that resets the password once', async () => {
    outbox.length = 0;
    await request(app).post('/api/auth/forgot-password').send({ email: reader.email }).expect(200);
    expect(outbox).toHaveLength(1);
    const token = tokenFrom(outbox[0]);

    await request(app).post('/api/auth/reset-password').send({ token, password: 'newshelf2026' }).expect(200);
    await request(app).post('/api/auth/login').send({ email: reader.email, password: 'newshelf2026' }).expect(200);
    await request(app).post('/api/auth/login').send({ email: reader.email, password: reader.password }).expect(401);
    await request(app).post('/api/auth/reset-password').send({ token, password: 'another2026' }).expect(400);
  });
});
