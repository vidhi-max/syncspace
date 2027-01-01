import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import {
  User,
  Workspace,
  WorkspaceMember,
  Invitation,
  Project,
  Document,
  DocumentVersion,
  Channel,
  Message,
  Notification,
  Resource,
  ActivityLog,
} from '../models/index.js';
import { hashToken, generateRawToken } from '../utils/slug.js';

async function seed() {
  await connectDB();

  console.log('[Seed] Clearing existing collections...');
  await Promise.all([
    User.deleteMany({}),
    Workspace.deleteMany({}),
    WorkspaceMember.deleteMany({}),
    Invitation.deleteMany({}),
    Project.deleteMany({}),
    Document.deleteMany({}),
    DocumentVersion.deleteMany({}),
    Channel.deleteMany({}),
    Message.deleteMany({}),
    Notification.deleteMany({}),
    Resource.deleteMany({}),
    ActivityLog.deleteMany({}),
  ]);

  console.log('[Seed] Creating team members...');
  const [maya, arjun, priya, dev] = await User.create([
    {
      name: 'Maya Lin',
      email: 'maya@syncspace.dev',
      password: 'Password123!',
      jobTitle: 'VP of Engineering',
      bio: 'Building reliable distributed systems and collaborative tools.',
      themePreference: 'light',
    },
    {
      name: 'Arjun Mehta',
      email: 'arjun@syncspace.dev',
      password: 'Password123!',
      jobTitle: 'Staff Backend Engineer',
      bio: 'APIs, CRDT synchronization, MongoDB performance, and real-time infrastructure.',
      themePreference: 'dark',
    },
    {
      name: 'Priya Nair',
      email: 'priya@syncspace.dev',
      password: 'Password123!',
      jobTitle: 'Product Designer',
      bio: 'Crafting calm, accessible SaaS interfaces and design systems.',
      themePreference: 'light',
    },
    {
      name: 'Dev Kapoor',
      email: 'dev@syncspace.dev',
      password: 'Password123!',
      jobTitle: 'QA & Release Lead',
      bio: 'End-to-end reliability, performance profiling, and security reviews.',
      themePreference: 'light',
    },
  ]);

  console.log('[Seed] Creating workspaces...');
  const coreWs = await Workspace.create({
    name: 'Nova Product Engineering',
    slug: 'nova-product-eng',
    description: 'Core platform architecture, sprint planning, RFCs, and launch readiness.',
    accentColor: '#0f766e',
    owner: maya._id,
    settings: { allowMemberInvites: true, defaultDocPermission: 'edit' },
  });

  const designWs = await Workspace.create({
    name: 'Design Systems Guild',
    slug: 'design-systems-guild',
    description: 'Component tokens, accessibility audits, and visual specifications.',
    accentColor: '#0369a1',
    owner: priya._id,
  });

  await WorkspaceMember.insertMany([
    { workspace: coreWs._id, user: maya._id, role: 'owner', invitedBy: maya._id },
    { workspace: coreWs._id, user: arjun._id, role: 'admin', invitedBy: maya._id },
    { workspace: coreWs._id, user: priya._id, role: 'member', invitedBy: maya._id },
    { workspace: coreWs._id, user: dev._id, role: 'viewer', invitedBy: maya._id },
    { workspace: designWs._id, user: priya._id, role: 'owner', invitedBy: priya._id },
    { workspace: designWs._id, user: maya._id, role: 'admin', invitedBy: priya._id },
  ]);

  const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  console.log('[Seed] Creating projects...');
  const [syncEngine, mobileApp, securityAudit] = await Project.create([
    {
      workspace: coreWs._id,
      name: 'Realtime CRDT Sync Engine',
      key: 'CRDT',
      description:
        'Design and roll out conflict-free collaborative editing using Yjs state vectors over Socket.IO binary frames with debounced MongoDB snapshots.',
      status: 'active',
      priority: 'critical',
      deadline: inDays(6),
      progress: 72,
      tags: ['backend', 'realtime', 'yjs'],
      members: [maya._id, arjun._id, dev._id],
      createdBy: maya._id,
    },
    {
      workspace: coreWs._id,
      name: 'Workspace Onboarding v2',
      key: 'ONBD',
      description:
        'Streamline team invitations, role assignment, and interactive empty states to cut time-to-first-document under 90 seconds.',
      status: 'active',
      priority: 'high',
      deadline: inDays(14),
      progress: 48,
      tags: ['design', 'growth', 'ux'],
      members: [maya._id, priya._id],
      createdBy: priya._id,
    },
    {
      workspace: coreWs._id,
      name: 'SOC2 Security & RBAC Audit',
      key: 'SEC',
      description:
        'Complete endpoint authorization review, upload MIME hardening, rate limiting validation, and token rotation policies.',
      status: 'planning',
      priority: 'high',
      deadline: inDays(21),
      progress: 25,
      tags: ['security', 'compliance'],
      members: [maya._id, arjun._id, dev._id],
      createdBy: arjun._id,
    },
    {
      workspace: designWs._id,
      name: 'Token Library v3',
      key: 'TOK',
      description: 'Unified light/dark semantic CSS variables, spacing scale, and WCAG AA contrast tokens.',
      status: 'active',
      priority: 'medium',
      deadline: inDays(10),
      progress: 60,
      tags: ['tokens', 'a11y'],
      members: [priya._id, maya._id],
      createdBy: priya._id,
    },
  ]);

  console.log('[Seed] Creating collaborative documents...');
  const rfcContent = `<h1>RFC-014: Conflict-Free Document Synchronization</h1>
<p><strong>Status:</strong> Approved &nbsp;|&nbsp; <strong>Owner:</strong> Arjun Mehta &nbsp;|&nbsp; <strong>Target Release:</strong> Q1 Sprint 4</p>
<h2>1. Problem Statement</h2>
<p>Naive last-write-wins document updates cause silent data loss whenever two engineers edit the same RFC concurrently. We need mathematically sound conflict resolution that works seamlessly over intermittent connections.</p>
<h2>2. Proposed Architecture</h2>
<ul>
  <li><strong>CRDT Core:</strong> Use Yjs <code>Y.Doc</code> structures shared between Tiptap editors and the Node.js Socket.IO server.</li>
  <li><strong>Incremental Sync:</strong> Clients exchange state vectors on join and only transfer missing deltas.</li>
  <li><strong>Durable Persistence:</strong> Debounce binary state updates into MongoDB alongside sanitized HTML snapshots and immutable version history rows.</li>
</ul>
<h2>3. Rollout Checklist</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="true"><p>Implement server-side Y.Doc registry with idle eviction</p></li>
  <li data-type="taskItem" data-checked="true"><p>Add RBAC check before joining any document socket room</p></li>
  <li data-type="taskItem" data-checked="false"><p>Run load benchmark with 50 simultaneous editors</p></li>
</ul>`;

  const doc1 = await Document.create({
    workspace: coreWs._id,
    project: syncEngine._id,
    title: 'RFC-014: Conflict-Free Document Sync',
    content: rfcContent,
    plainText: 'RFC-014 Conflict-Free Document Synchronization CRDT Yjs Socket.IO MongoDB version history rollout checklist',
    version: 2,
    visibility: 'workspace',
    workspacePermission: 'edit',
    tags: ['rfc', 'architecture', 'crdt'],
    author: arjun._id,
    lastEditedBy: maya._id,
  });

  await DocumentVersion.insertMany([
    {
      document: doc1._id,
      versionNumber: 1,
      title: 'RFC-014: Conflict-Free Document Sync',
      content: '<h1>RFC-014: Initial Draft</h1><p>Exploring OT vs CRDT synchronization tradeoffs.</p>',
      summary: 'Initial draft outline',
      createdBy: arjun._id,
    },
    {
      document: doc1._id,
      versionNumber: 2,
      title: doc1.title,
      content: rfcContent,
      summary: 'Approved architecture and rollout checklist',
      createdBy: maya._id,
    },
  ]);

  const doc2 = await Document.create({
    workspace: coreWs._id,
    project: mobileApp._id,
    title: 'Onboarding v2 Spec & Copy',
    content: '<h1>Workspace Onboarding v2</h1><p>Key product goal: help new engineering teams go from sign-up to live collaborative editing in under 90 seconds.</p><h2>Key Milestones</h2><ol><li>Create workspace with accent branding</li><li>Invite teammates with explicit RBAC roles</li><li>Launch first project and collaborative spec</li></ol>',
    plainText: 'Workspace Onboarding v2 create workspace invite teammates RBAC roles launch first project',
    version: 1,
    visibility: 'workspace',
    workspacePermission: 'edit',
    tags: ['product', 'spec'],
    author: priya._id,
    lastEditedBy: priya._id,
  });

  await DocumentVersion.create({
    document: doc2._id,
    versionNumber: 1,
    title: doc2.title,
    content: doc2.content,
    summary: 'Initial product specification',
    createdBy: priya._id,
  });

  console.log('[Seed] Creating channels and messages...');
  const [generalCh, engCh, dmMayaArjun] = await Channel.create([
    {
      workspace: coreWs._id,
      name: 'general',
      description: 'Workspace-wide announcements, demos, and milestones.',
      type: 'channel',
      isDefault: true,
      members: [maya._id, arjun._id, priya._id, dev._id],
      createdBy: maya._id,
      lastMessagePreview: 'RFC-014 is approved! Feel free to jump in and edit the rollout checklist.',
      lastMessageAt: new Date(Date.now() - 10 * 60 * 1000),
    },
    {
      workspace: coreWs._id,
      name: 'engineering',
      description: 'Architecture decisions, PR reviews, and deployment updates.',
      type: 'channel',
      members: [maya._id, arjun._id, priya._id, dev._id],
      project: syncEngine._id,
      createdBy: arjun._id,
      lastMessagePreview: 'Pushed the Yjs state vector diff handler and added RBAC socket guards.',
      lastMessageAt: new Date(Date.now() - 25 * 60 * 1000),
    },
    {
      workspace: coreWs._id,
      type: 'direct',
      isPrivate: true,
      members: [maya._id, arjun._id],
      createdBy: maya._id,
      lastMessagePreview: 'Let us walk through the CRDT load test results after standup.',
      lastMessageAt: new Date(Date.now() - 5 * 60 * 1000),
    },
  ]);

  await Channel.create({
    workspace: designWs._id,
    name: 'general',
    description: 'Design guild discussions.',
    type: 'channel',
    isDefault: true,
    members: [priya._id, maya._id],
    createdBy: priya._id,
  });

  await Message.insertMany([
    {
      workspace: coreWs._id,
      channel: generalCh._id,
      sender: maya._id,
      content: 'Welcome to Nova Product Engineering on SyncSpace! All specs, projects, and channels are live.',
      readBy: [maya._id, arjun._id, priya._id, dev._id],
      createdAt: new Date(Date.now() - 60 * 60 * 1000),
    },
    {
      workspace: coreWs._id,
      channel: generalCh._id,
      sender: arjun._id,
      content: 'RFC-014 is approved! Feel free to jump in and edit the rollout checklist.',
      readBy: [arjun._id],
      createdAt: new Date(Date.now() - 10 * 60 * 1000),
    },
    {
      workspace: coreWs._id,
      channel: engCh._id,
      sender: arjun._id,
      content: 'Pushed the Yjs state vector diff handler and added RBAC socket guards.',
      readBy: [arjun._id, maya._id],
      createdAt: new Date(Date.now() - 25 * 60 * 1000),
    },
    {
      workspace: coreWs._id,
      channel: dmMayaArjun._id,
      sender: arjun._id,
      content: 'Let us walk through the CRDT load test results after standup.',
      readBy: [arjun._id],
      createdAt: new Date(Date.now() - 5 * 60 * 1000),
    },
  ]);

  console.log('[Seed] Creating shared resources, invitations, notifications, and activity...');
  await Resource.insertMany([
    {
      workspace: coreWs._id,
      project: syncEngine._id,
      title: 'Yjs Official Architecture Guide',
      description: 'Reference documentation on Y.Doc updates, state vectors, and CRDT merging.',
      kind: 'link',
      url: 'https://docs.yjs.dev/',
      tags: ['crdt', 'docs'],
      uploadedBy: arjun._id,
    },
    {
      workspace: coreWs._id,
      project: mobileApp._id,
      title: 'Socket.IO v4 Rooms & Namespaces',
      description: 'Best practices for authenticated rooms, acknowledgements, and scaling.',
      kind: 'link',
      url: 'https://socket.io/docs/v4/',
      tags: ['realtime', 'reference'],
      uploadedBy: priya._id,
    },
    {
      workspace: coreWs._id,
      project: securityAudit._id,
      title: 'OWASP Node.js Security Cheat Sheet',
      description: 'Checklist covering JWT handling, rate limiting, CORS, and file uploads.',
      kind: 'link',
      url: 'https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html',
      tags: ['security', 'audit'],
      uploadedBy: dev._id,
    },
  ]);

  await Invitation.create({
    workspace: coreWs._id,
    email: 'newengineer@syncspace.dev',
    role: 'member',
    tokenHash: hashToken(generateRawToken(24)),
    invitedBy: maya._id,
    expiresAt: inDays(7),
  });

  await Notification.insertMany([
    {
      recipient: maya._id,
      actor: arjun._id,
      workspace: coreWs._id,
      type: 'document_update',
      title: 'Updated: RFC-014: Conflict-Free Document Sync',
      message: 'Arjun Mehta finalized the CRDT rollout checklist.',
      link: `/workspaces/${coreWs._id}/documents/${doc1._id}`,
    },
    {
      recipient: maya._id,
      actor: arjun._id,
      workspace: coreWs._id,
      type: 'new_message',
      title: 'New message from Arjun Mehta',
      message: 'Let us walk through the CRDT load test results after standup.',
      link: `/workspaces/${coreWs._id}/chat?channel=${dmMayaArjun._id}`,
    },
    {
      recipient: maya._id,
      actor: priya._id,
      workspace: coreWs._id,
      type: 'project_assignment',
      title: 'Assigned to Workspace Onboarding v2',
      message: 'Priya Nair added you to project "Workspace Onboarding v2".',
      link: `/workspaces/${coreWs._id}/projects/${mobileApp._id}`,
    },
  ]);

  await ActivityLog.insertMany([
    {
      workspace: coreWs._id,
      project: syncEngine._id,
      actor: arjun._id,
      action: 'document.version_saved',
      targetType: 'document',
      targetId: doc1._id,
      summary: 'Arjun Mehta saved version v2 of "RFC-014: Conflict-Free Document Sync"',
    },
    {
      workspace: coreWs._id,
      project: mobileApp._id,
      actor: priya._id,
      action: 'project.created',
      targetType: 'project',
      targetId: mobileApp._id,
      summary: 'Priya Nair created project "Workspace Onboarding v2"',
    },
    {
      workspace: coreWs._id,
      project: securityAudit._id,
      actor: dev._id,
      action: 'resource.link_shared',
      targetType: 'resource',
      summary: 'Dev Kapoor shared link "OWASP Node.js Security Cheat Sheet"',
    },
    {
      workspace: coreWs._id,
      actor: maya._id,
      action: 'member.invited',
      targetType: 'invitation',
      summary: 'Maya Lin invited newengineer@syncspace.dev as member',
    },
  ]);

  console.log('\n[Seed] Complete! Demo credentials:');
  console.log('  Owner  : maya@syncspace.dev   / Password123!');
  console.log('  Admin  : arjun@syncspace.dev  / Password123!');
  console.log('  Member : priya@syncspace.dev  / Password123!');
  console.log('  Viewer : dev@syncspace.dev    / Password123!\n');

  await disconnectDB();
  if (mongoose.connection.readyState === 0) process.exit(0);
}

seed().catch(async (err) => {
  console.error('[Seed] Failed:', err);
  await disconnectDB();
  process.exit(1);
});
