import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { initTestApp, clearTestDB, closeTestDB } from './setup.js';

let app;

describe('Projects CRUD & Dashboard API', () => {
  before(async () => {
    app = await initTestApp();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    await closeTestDB();
  });

  it('supports create, update, archive, search, dashboard metrics, and delete', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Maya Lin',
      email: 'maya@syncspace.dev',
      password: 'Password123!',
    });
    const token = reg.body.data.token;

    const ws = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Product Eng' });
    const wsId = ws.body.data.workspace._id;

    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const createRes = await request(app)
      .post(`/api/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Realtime Sync v2',
        key: 'SYNC',
        description: 'CRDT rollout',
        priority: 'high',
        deadline: futureDate,
      });
    assert.equal(createRes.status, 201);
    const projectId = createRes.body.data.project._id;

    // Dashboard reflects live MongoDB data
    const dash = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(dash.status, 200);
    assert.equal(dash.body.data.metrics.totalWorkspaces, 1);
    assert.equal(dash.body.data.metrics.activeProjects, 1);
    assert.equal(dash.body.data.upcomingDeadlines.length, 1);

    // Search
    const search = await request(app)
      .get(`/api/workspaces/${wsId}/projects?search=Realtime`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(search.body.data.projects.length, 1);

    // Update progress & archive
    const updated = await request(app)
      .patch(`/api/workspaces/${wsId}/projects/${projectId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ progress: 85, status: 'archived' });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.project.progress, 85);
    assert.equal(updated.body.data.project.status, 'archived');

    // Archived hidden by default
    const activeOnly = await request(app)
      .get(`/api/workspaces/${wsId}/projects`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(activeOnly.body.data.projects.length, 0);

    // Delete
    const del = await request(app)
      .delete(`/api/workspaces/${wsId}/projects/${projectId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(del.status, 200);
  });
});
