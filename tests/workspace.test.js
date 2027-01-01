import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { initTestApp, clearTestDB, closeTestDB } from './setup.js';

let app;

async function registerUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123!',
  });
  return { token: res.body.data.token, user: res.body.data.user };
}

describe('Workspaces, Invitations & RBAC API', () => {
  before(async () => {
    app = await initTestApp();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    await closeTestDB();
  });

  it('creates workspace, invites members, accepts/rejects, and enforces RBAC', async () => {
    const owner = await registerUser('Owner User', 'owner@syncspace.dev');
    const viewer = await registerUser('Viewer User', 'viewer@syncspace.dev');
    const outsider = await registerUser('Outsider User', 'outsider@syncspace.dev');

    // Create workspace
    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Core Platform', description: 'Main eng workspace' });
    assert.equal(wsRes.status, 201);
    const wsId = wsRes.body.data.workspace._id;

    // Outsider cannot read workspace
    const denied = await request(app)
      .get(`/api/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    assert.equal(denied.status, 403);

    // Owner invites viewer as 'viewer'
    const invRes = await request(app)
      .post(`/api/workspaces/${wsId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: viewer.user.email, role: 'viewer' });
    assert.equal(invRes.status, 201);
    const invId = invRes.body.data.invitation._id;

    // Viewer lists pending invites and accepts
    const myInv = await request(app)
      .get('/api/workspaces/invitations/mine')
      .set('Authorization', `Bearer ${viewer.token}`);
    assert.equal(myInv.body.data.invitations.length, 1);

    const accept = await request(app)
      .post(`/api/workspaces/invitations/${invId}/accept`)
      .set('Authorization', `Bearer ${viewer.token}`);
    assert.equal(accept.status, 200);

    // Viewer can read workspace, cannot update settings or create projects
    const viewerGet = await request(app)
      .get(`/api/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    assert.equal(viewerGet.status, 200);

    const viewerPatch = await request(app)
      .patch(`/api/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Hacked Name' });
    assert.equal(viewerPatch.status, 403);

    const viewerProj = await request(app)
      .post(`/api/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Unauthorized Project' });
    assert.equal(viewerProj.status, 403);

    // Owner promotes viewer to admin, then removes member
    const promote = await request(app)
      .patch(`/api/workspaces/${wsId}/members/${viewer.user._id}/role`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'admin' });
    assert.equal(promote.status, 200);

    // Admin still cannot delete workspace (owner only)
    const adminDel = await request(app)
      .delete(`/api/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    assert.equal(adminDel.status, 403);

    const remove = await request(app)
      .delete(`/api/workspaces/${wsId}/members/${viewer.user._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(remove.status, 200);
  });
});
