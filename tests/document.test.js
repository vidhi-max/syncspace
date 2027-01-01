import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import * as Y from 'yjs';
import { io as ioClient } from 'socket.io-client';
import { initTestApp, clearTestDB, closeTestDB } from './setup.js';
import { initSocketServer } from '../src/sockets/index.js';

let app;
let server;
let io;
let port;

async function setupUserAndWorkspace() {
  const u1 = await request(app).post('/api/auth/register').send({
    name: 'Alice',
    email: 'alice@syncspace.dev',
    password: 'Password123!',
  });
  const u2 = await request(app).post('/api/auth/register').send({
    name: 'Bob',
    email: 'bob@syncspace.dev',
    password: 'Password123!',
  });

  const ws = await request(app)
    .post('/api/workspaces')
    .set('Authorization', `Bearer ${u1.body.data.token}`)
    .send({ name: 'Docs Lab' });
  const wsId = ws.body.data.workspace._id;

  const inv = await request(app)
    .post(`/api/workspaces/${wsId}/invitations`)
    .set('Authorization', `Bearer ${u1.body.data.token}`)
    .send({ email: 'bob@syncspace.dev', role: 'member' });
  await request(app)
    .post(`/api/workspaces/invitations/${inv.body.data.invitation._id}/accept`)
    .set('Authorization', `Bearer ${u2.body.data.token}`);

  return {
    alice: { token: u1.body.data.token, user: u1.body.data.user },
    bob: { token: u2.body.data.token, user: u2.body.data.user },
    wsId,
  };
}

describe('Collaborative Documents, Versions, Permissions & Yjs Sync', () => {
  before(async () => {
    app = await initTestApp();
    server = http.createServer(app);
    io = initSocketServer(server);
    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    if (io) io.close();
    await new Promise((resolve) => server.close(resolve));
    await closeTestDB();
  });

  it('handles version history, optimistic locking, permissions, and share links', async () => {
    const { alice, bob, wsId } = await setupUserAndWorkspace();

    const created = await request(app)
      .post(`/api/workspaces/${wsId}/documents`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ title: 'RFC Spec', content: '<p>Version 1 body</p>' });
    assert.equal(created.status, 201);
    const docId = created.body.data.document._id;

    // Save version 2
    const v2 = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        content: '<p>Version 2 body</p>',
        baseVersion: 1,
        createSnapshot: true,
        snapshotSummary: 'Second revision',
      });
    assert.equal(v2.status, 200);
    assert.equal(v2.body.data.document.version, 2);

    // Stale optimistic concurrency write returns 409 Conflict
    const conflict = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ content: '<p>Stale overwrite</p>', baseVersion: 1 });
    assert.equal(conflict.status, 409);

    // List versions and restore v1
    const versionsRes = await request(app)
      .get(`/api/documents/${docId}/versions`)
      .set('Authorization', `Bearer ${alice.token}`);
    const v1 = versionsRes.body.data.versions.find((v) => v.versionNumber === 1);
    assert.ok(v1);

    const restored = await request(app)
      .post(`/api/documents/${docId}/versions/${v1._id}/restore`)
      .set('Authorization', `Bearer ${alice.token}`);
    assert.equal(restored.status, 200);
    assert.equal(restored.body.data.document.content, '<p>Version 1 body</p>');

    // Restrict document and enable public read-only link
    const permRes = await request(app)
      .patch(`/api/documents/${docId}/permissions`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ visibility: 'restricted', isShareLinkEnabled: true });
    assert.equal(permRes.status, 200);
    const shareToken = permRes.body.data.document.shareToken;
    assert.ok(shareToken);

    // Bob now denied direct access
    const bobDenied = await request(app)
      .get(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${bob.token}`);
    assert.equal(bobDenied.status, 403);

    // Public share link works
    const publicRead = await request(app).get(`/api/documents/shared/${shareToken}`);
    assert.equal(publicRead.status, 200);
    assert.equal(publicRead.body.data.document.title, 'RFC Spec');
  });

  it('merges concurrent Yjs CRDT edits from two Socket.IO clients without overwriting', async () => {
    const { alice, bob, wsId } = await setupUserAndWorkspace();

    const created = await request(app)
      .post(`/api/workspaces/${wsId}/documents`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ title: 'Live Doc', content: '<p></p>' });
    const docId = created.body.data.document._id;

    const url = `http://127.0.0.1:${port}`;
    const sAlice = ioClient(url, { auth: { token: alice.token }, transports: ['websocket'] });
    const sBob = ioClient(url, { auth: { token: bob.token }, transports: ['websocket'] });

    await Promise.all([
      new Promise((res) => (sAlice.connected ? res() : sAlice.once('connect', res))),
      new Promise((res) => (sBob.connected ? res() : sBob.once('connect', res))),
    ]);

    const yAlice = new Y.Doc();
    const yBob = new Y.Doc();

    const aliceReceived = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Alice timed out waiting for Bob update')), 5000);
      sAlice.on('doc:update', ({ update }) => {
        clearTimeout(t);
        Y.applyUpdate(yAlice, new Uint8Array(update), 'remote');
        resolve();
      });
    });

    const bobReceived = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Bob timed out waiting for Alice update')), 5000);
      sBob.on('doc:update', ({ update }) => {
        clearTimeout(t);
        Y.applyUpdate(yBob, new Uint8Array(update), 'remote');
        resolve();
      });
    });

    try {
      await Promise.all([
        new Promise((res) => sAlice.emit('doc:join', { docId }, res)),
        new Promise((res) => sBob.emit('doc:join', { docId }, res)),
      ]);

      yAlice.on('update', (u, origin) => {
        if (origin !== 'remote') sAlice.emit('doc:update', { docId, update: Array.from(u) });
      });
      yBob.on('update', (u, origin) => {
        if (origin !== 'remote') sBob.emit('doc:update', { docId, update: Array.from(u) });
      });

      // Both insert text concurrently into the shared Y.Text
      yAlice.getText('body').insert(0, 'Hello ');
      yBob.getText('body').insert(0, 'World!');

      await Promise.all([aliceReceived, bobReceived]);

      // Both replicas MUST converge to the exact same merged string containing BOTH edits
      const aliceText = yAlice.getText('body').toString();
      const bobText = yBob.getText('body').toString();
      assert.equal(aliceText, bobText);
      assert.ok(aliceText.includes('Hello '));
      assert.ok(aliceText.includes('World!'));
    } finally {
      sAlice.disconnect();
      sBob.disconnect();
      yAlice.destroy();
      yBob.destroy();
      await new Promise((res) => setTimeout(res, 150));
    }
  });
});
