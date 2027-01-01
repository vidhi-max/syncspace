import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { initTestApp, clearTestDB, closeTestDB } from './setup.js';

let app;

describe('Messaging, Resources & Notifications API', () => {
  before(async () => {
    app = await initTestApp();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    await closeTestDB();
  });

  it('handles channels, DMs, message edit/delete, read status, links, and notifications', async () => {
    const a = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@syncspace.dev',
      password: 'Password123!',
    });
    const b = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'bob@syncspace.dev',
      password: 'Password123!',
    });

    const aToken = a.body.data.token;
    const bToken = b.body.data.token;
    const bId = b.body.data.user._id;

    const ws = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${aToken}`)
      .send({ name: 'Comms Team' });
    const wsId = ws.body.data.workspace._id;

    const inv = await request(app)
      .post(`/api/workspaces/${wsId}/invitations`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ email: 'bob@syncspace.dev', role: 'member' });
    await request(app)
      .post(`/api/workspaces/invitations/${inv.body.data.invitation._id}/accept`)
      .set('Authorization', `Bearer ${bToken}`);

    // Create channel
    const chRes = await request(app)
      .post(`/api/workspaces/${wsId}/channels`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ name: 'design-reviews', description: 'UI critiques' });
    assert.equal(chRes.status, 201);
    const chId = chRes.body.data.channel._id;

    // Send message
    const msgRes = await request(app)
      .post(`/api/channels/${chId}/messages`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ content: 'Review the updated sidebar tokens.' });
    assert.equal(msgRes.status, 201);
    const msgId = msgRes.body.data.message._id;

    // Bob edits denied
    const bobEdit = await request(app)
      .patch(`/api/messages/${msgId}`)
      .set('Authorization', `Bearer ${bToken}`)
      .send({ content: 'Tampered' });
    assert.equal(bobEdit.status, 403);

    // Alice edits message
    const edited = await request(app)
      .patch(`/api/messages/${msgId}`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ content: 'Review the updated dark/light sidebar tokens.' });
    assert.equal(edited.status, 200);
    assert.ok(edited.body.data.message.editedAt);

    // Start DM & send message (triggers notification for Bob)
    const dmRes = await request(app)
      .post(`/api/workspaces/${wsId}/direct`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ targetUserId: bId });
    assert.equal(dmRes.status, 200);
    const dmId = dmRes.body.data.channel._id;

    await request(app)
      .post(`/api/channels/${dmId}/messages`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ content: 'Hey Bob, quick question on the API schema.' });

    const notifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${bToken}`);
    assert.equal(notifs.status, 200);
    assert.ok(notifs.body.data.unreadCount >= 1);

    await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${bToken}`);

    const afterRead = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${bToken}`);
    assert.equal(afterRead.body.data.unreadCount, 0);

    // Share link resource
    const linkRes = await request(app)
      .post(`/api/workspaces/${wsId}/resources/link`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ title: 'MongoDB Docs', url: 'https://www.mongodb.com/docs/' });
    assert.equal(linkRes.status, 201);

    const searchRes = await request(app)
      .get(`/api/workspaces/${wsId}/resources?search=MongoDB`)
      .set('Authorization', `Bearer ${bToken}`);
    assert.equal(searchRes.body.data.resources.length, 1);

    // Delete message
    const delMsg = await request(app)
      .delete(`/api/messages/${msgId}`)
      .set('Authorization', `Bearer ${aToken}`);
    assert.equal(delMsg.status, 200);
  });
});
