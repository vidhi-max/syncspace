import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { initTestApp, clearTestDB, closeTestDB } from './setup.js';

let app;

describe('Authentication & User Management API', () => {
  before(async () => {
    app = await initTestApp();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    await closeTestDB();
  });

  it('registers a user without exposing password hash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ada@syncspace.dev',
      password: 'StrongPassword123!',
      jobTitle: 'Architect',
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, 'ada@syncspace.dev');
    assert.equal(res.body.data.user.password, undefined);
    assert.equal(res.body.data.user.resetPasswordTokenHash, undefined);
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Ada',
      email: 'ada@syncspace.dev',
      password: 'Password123!',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Ada 2',
      email: 'ada@syncspace.dev',
      password: 'Password123!',
    });

    assert.equal(dup.status, 409);
    assert.equal(dup.body.success, false);
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Grace Hopper',
      email: 'grace@syncspace.dev',
      password: 'Password123!',
    });

    const bad = await request(app).post('/api/auth/login').send({
      email: 'grace@syncspace.dev',
      password: 'WrongPassword!',
    });
    assert.equal(bad.status, 401);

    const good = await request(app).post('/api/auth/login').send({
      email: 'grace@syncspace.dev',
      password: 'Password123!',
    });
    assert.equal(good.status, 200);
    assert.ok(good.body.data.token);
    assert.equal(good.body.data.user.password, undefined);
  });

  it('protects /api/auth/me and updates profile', async () => {
    const unauth = await request(app).get('/api/auth/me');
    assert.equal(unauth.status, 401);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Linus',
      email: 'linus@syncspace.dev',
      password: 'Password123!',
    });
    const token = reg.body.data.token;

    const patch = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Linus Torvalds', jobTitle: 'Principal Engineer', themePreference: 'dark' });

    assert.equal(patch.status, 200);
    assert.equal(patch.body.data.user.name, 'Linus Torvalds');
    assert.equal(patch.body.data.user.themePreference, 'dark');
  });

  it('supports password change and forgot/reset password flow', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Margaret',
      email: 'margaret@syncspace.dev',
      password: 'OldPassword123!',
    });
    const token = reg.body.data.token;

    const changed = await request(app)
      .patch('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'OldPassword123!', newPassword: 'NewPassword456!' });
    assert.equal(changed.status, 200);
    const newToken = changed.body.data.token;
    assert.ok(newToken);

    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'margaret@syncspace.dev' });
    assert.equal(forgot.status, 200);
    assert.ok(forgot.body.data.resetPreviewUrl);

    const rawResetToken = new URL(forgot.body.data.resetPreviewUrl).searchParams.get('token');
    const reset = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawResetToken, password: 'FinalPassword789!' });
    assert.equal(reset.status, 200);

    const loginCheck = await request(app).post('/api/auth/login').send({
      email: 'margaret@syncspace.dev',
      password: 'FinalPassword789!',
    });
    assert.equal(loginCheck.status, 200);
  });
});
