import { Workspace } from '../models/Workspace.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { Invitation } from '../models/Invitation.js';
import { User } from '../models/User.js';
import { Channel } from '../models/Channel.js';
import { Project } from '../models/Project.js';
import { Document } from '../models/Document.js';
import { Resource } from '../models/Resource.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createSlug, generateRawToken, hashToken } from '../utils/slug.js';
import { isValidObjectId } from '../middleware/rbac.js';
import { logActivity } from '../services/activityService.js';
import { createNotification, notifyMany } from '../services/notificationService.js';
import { sendWorkspaceInviteEmail } from '../services/emailService.js';
import env from '../config/env.js';

export const listWorkspaces = asyncHandler(async (req, res) => {
  const memberships = await WorkspaceMember.find({ user: req.user._id })
    .populate('workspace')
    .sort({ createdAt: -1 })
    .lean();

  const valid = memberships.filter((m) => m.workspace);
  const workspaceIds = valid.map((m) => m.workspace._id);

  const [memberCounts, projectCounts, docCounts] = await Promise.all([
    WorkspaceMember.aggregate([
      { $match: { workspace: { $in: workspaceIds } } },
      { $group: { _id: '$workspace', count: { $sum: 1 } } },
    ]),
    Project.aggregate([
      { $match: { workspace: { $in: workspaceIds }, status: { $ne: 'archived' } } },
      { $group: { _id: '$workspace', count: { $sum: 1 } } },
    ]),
    Document.aggregate([
      { $match: { workspace: { $in: workspaceIds } } },
      { $group: { _id: '$workspace', count: { $sum: 1 } } },
    ]),
  ]);

  const mMap = Object.fromEntries(memberCounts.map((r) => [String(r._id), r.count]));
  const pMap = Object.fromEntries(projectCounts.map((r) => [String(r._id), r.count]));
  const dMap = Object.fromEntries(docCounts.map((r) => [String(r._id), r.count]));

  const workspaces = valid.map((m) => ({
    ...m.workspace,
    role: m.role,
    joinedAt: m.joinedAt,
    stats: {
      members: mMap[String(m.workspace._id)] || 1,
      projects: pMap[String(m.workspace._id)] || 0,
      documents: dMap[String(m.workspace._id)] || 0,
    },
  }));

  res.json({ success: true, data: { workspaces } });
});

export const createWorkspace = asyncHandler(async (req, res) => {
  const { name, description, accentColor } = req.body;
  const slug = createSlug(name);

  const workspace = await Workspace.create({
    name: name.trim(),
    slug,
    description: (description || '').trim(),
    accentColor: accentColor || '#0f766e',
    owner: req.user._id,
  });

  await WorkspaceMember.create({
    workspace: workspace._id,
    user: req.user._id,
    role: 'owner',
    invitedBy: req.user._id,
  });

  // Create default channels
  await Channel.insertMany([
    {
      workspace: workspace._id,
      name: 'general',
      description: 'Workspace-wide announcements and team updates.',
      type: 'channel',
      isDefault: true,
      members: [req.user._id],
      createdBy: req.user._id,
    },
    {
      workspace: workspace._id,
      name: 'engineering',
      description: 'Architecture decisions, PRs, and technical notes.',
      type: 'channel',
      isDefault: false,
      members: [req.user._id],
      createdBy: req.user._id,
    },
  ]);

  await logActivity({
    workspace: workspace._id,
    actor: req.user._id,
    action: 'workspace.created',
    targetType: 'workspace',
    targetId: workspace._id,
    summary: `${req.user.name} created workspace "${workspace.name}"`,
  });

  res.status(201).json({
    success: true,
    message: 'Workspace created successfully.',
    data: {
      workspace: {
        ...workspace.toJSON(),
        role: 'owner',
        stats: { members: 1, projects: 0, documents: 0 },
      },
    },
  });
});

export const getWorkspaceDetails = asyncHandler(async (req, res) => {
  const workspaceId = req.workspaceId;

  const [workspace, members, pendingInvitations, projects, recentDocs, recentActivity, resourceCount] =
    await Promise.all([
      Workspace.findById(workspaceId).populate('owner', 'name email avatarUrl').lean(),
      WorkspaceMember.find({ workspace: workspaceId })
        .populate('user', 'name email avatarUrl jobTitle isOnline lastSeenAt')
        .sort({ joinedAt: 1 })
        .lean(),
      ['owner', 'admin'].includes(req.membership.role)
        ? Invitation.find({
            workspace: workspaceId,
            status: 'pending',
            expiresAt: { $gt: new Date() },
          })
            .populate('invitedBy', 'name email')
            .sort({ createdAt: -1 })
            .lean()
        : [],
      Project.find({ workspace: workspaceId })
        .populate('members', 'name avatarUrl email')
        .sort({ updatedAt: -1 })
        .limit(8)
        .lean(),
      Document.find({ workspace: workspaceId })
        .select('title project version lastEditedBy lastSavedAt updatedAt visibility tags')
        .populate('lastEditedBy', 'name avatarUrl')
        .populate('project', 'name key')
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
      ActivityLog.find({ workspace: workspaceId })
        .populate('actor', 'name avatarUrl')
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      Resource.countDocuments({ workspace: workspaceId }),
    ]);

  if (!workspace) {
    throw new ApiError(404, 'Workspace not found.');
  }

  res.json({
    success: true,
    data: {
      workspace: { ...workspace, role: req.membership.role },
      members,
      invitations: pendingInvitations,
      projects,
      recentDocuments: recentDocs,
      recentActivity,
      stats: {
        members: members.length,
        projects: projects.filter((p) => p.status !== 'archived').length,
        documents: recentDocs.length,
        resources: resourceCount,
      },
    },
  });
});

export const updateWorkspace = asyncHandler(async (req, res) => {
  const updates = {};
  if (typeof req.body.name === 'string') updates.name = req.body.name.trim();
  if (typeof req.body.description === 'string') updates.description = req.body.description.trim();
  if (typeof req.body.accentColor === 'string') updates.accentColor = req.body.accentColor;
  if (req.body.settings && typeof req.body.settings === 'object') {
    if (typeof req.body.settings.allowMemberInvites === 'boolean') {
      updates['settings.allowMemberInvites'] = req.body.settings.allowMemberInvites;
    }
    if (['edit', 'comment', 'view'].includes(req.body.settings.defaultDocPermission)) {
      updates['settings.defaultDocPermission'] = req.body.settings.defaultDocPermission;
    }
  }

  const workspace = await Workspace.findByIdAndUpdate(req.workspaceId, { $set: updates }, {
    new: true,
    runValidators: true,
  });

  await logActivity({
    workspace: req.workspaceId,
    actor: req.user._id,
    action: 'workspace.updated',
    targetType: 'workspace',
    targetId: workspace._id,
    summary: `${req.user.name} updated workspace settings`,
  });

  res.json({
    success: true,
    message: 'Workspace updated.',
    data: { workspace: { ...workspace.toJSON(), role: req.membership.role } },
  });
});

export const deleteWorkspace = asyncHandler(async (req, res) => {
  const workspaceId = req.workspaceId;
  await Promise.all([
    Workspace.findByIdAndDelete(workspaceId),
    WorkspaceMember.deleteMany({ workspace: workspaceId }),
    Invitation.deleteMany({ workspace: workspaceId }),
    Project.deleteMany({ workspace: workspaceId }),
    Document.deleteMany({ workspace: workspaceId }),
    Channel.deleteMany({ workspace: workspaceId }),
    Resource.deleteMany({ workspace: workspaceId }),
    ActivityLog.deleteMany({ workspace: workspaceId }),
  ]);

  res.json({ success: true, message: 'Workspace permanently deleted.' });
});

export const listMembers = asyncHandler(async (req, res) => {
  const members = await WorkspaceMember.find({ workspace: req.workspaceId })
    .populate('user', 'name email avatarUrl jobTitle isOnline lastSeenAt')
    .sort({ joinedAt: 1 })
    .lean();

  res.json({ success: true, data: { members } });
});

export const inviteMember = asyncHandler(async (req, res) => {
  const workspace = await Workspace.findById(req.workspaceId);
  if (!workspace) throw new ApiError(404, 'Workspace not found.');

  const isPrivileged = ['owner', 'admin'].includes(req.membership.role);
  const memberInvitesAllowed =
    req.membership.role === 'member' && workspace.settings?.allowMemberInvites;

  if (!isPrivileged && !memberInvitesAllowed) {
    throw new ApiError(403, 'You do not have permission to invite members to this workspace.');
  }

  const email = String(req.body.email).toLowerCase().trim();
  const requestedRole = req.body.role || 'member';
  if (!['admin', 'member', 'viewer'].includes(requestedRole)) {
    throw new ApiError(400, 'Role must be admin, member, or viewer.');
  }
  if (requestedRole === 'admin' && req.membership.role !== 'owner') {
    throw new ApiError(403, 'Only the workspace owner can invite admins.');
  }

  const existingUser = await User.findOne({ email }).lean();
  if (existingUser) {
    const existingMember = await WorkspaceMember.findOne({
      workspace: req.workspaceId,
      user: existingUser._id,
    }).lean();
    if (existingMember) {
      throw new ApiError(409, 'This user is already a member of the workspace.');
    }
  }

  const existingInvite = await Invitation.findOne({
    workspace: req.workspaceId,
    email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  });
  if (existingInvite) {
    throw new ApiError(409, 'A pending invitation already exists for this email.');
  }

  const rawToken = generateRawToken(24);
  const expiresAt = new Date(Date.now() + env.inviteExpiresDays * 24 * 60 * 60 * 1000);

  const invitation = await Invitation.create({
    workspace: req.workspaceId,
    email,
    role: requestedRole,
    tokenHash: hashToken(rawToken),
    invitedBy: req.user._id,
    expiresAt,
  });

  await sendWorkspaceInviteEmail({
    email,
    workspaceName: workspace.name,
    inviterName: req.user.name,
    role: requestedRole,
    inviteToken: rawToken,
  });

  if (existingUser) {
    await createNotification({
      recipient: existingUser._id,
      actor: req.user._id,
      workspace: workspace._id,
      type: 'workspace_invite',
      title: `Invitation to ${workspace.name}`,
      message: `${req.user.name} invited you to join "${workspace.name}" as ${requestedRole}.`,
      link: '/notifications',
      metadata: { invitationId: invitation._id, workspaceId: workspace._id, role: requestedRole },
    });
  }

  await logActivity({
    workspace: req.workspaceId,
    actor: req.user._id,
    action: 'member.invited',
    targetType: 'invitation',
    targetId: invitation._id,
    summary: `${req.user.name} invited ${email} as ${requestedRole}`,
  });

  res.status(201).json({
    success: true,
    message: `Invitation sent to ${email}.`,
    data: {
      invitation: invitation.toJSON(),
      ...(!env.isProd ? { inviteTokenPreview: rawToken } : {}),
    },
  });
});

export const listMyInvitations = asyncHandler(async (req, res) => {
  const invitations = await Invitation.find({
    email: req.user.email.toLowerCase(),
    status: 'pending',
    expiresAt: { $gt: new Date() },
  })
    .populate('workspace', 'name description accentColor slug')
    .populate('invitedBy', 'name email avatarUrl')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: { invitations } });
});

export const acceptInvitation = asyncHandler(async (req, res) => {
  const { invitationId } = req.params;
  if (!isValidObjectId(invitationId)) {
    throw new ApiError(400, 'Invalid invitation ID.');
  }

  const invitation = await Invitation.findById(invitationId).populate('workspace', 'name owner');
  if (!invitation) throw new ApiError(404, 'Invitation not found.');

  if (invitation.email.toLowerCase() !== req.user.email.toLowerCase()) {
    throw new ApiError(403, 'This invitation was sent to a different email address.');
  }
  if (invitation.status !== 'pending') {
    throw new ApiError(400, `This invitation has already been ${invitation.status}.`);
  }
  if (invitation.expiresAt < new Date()) {
    invitation.status = 'expired';
    await invitation.save();
    throw new ApiError(400, 'This invitation has expired.');
  }

  const exists = await WorkspaceMember.findOne({
    workspace: invitation.workspace._id,
    user: req.user._id,
  });
  if (!exists) {
    await WorkspaceMember.create({
      workspace: invitation.workspace._id,
      user: req.user._id,
      role: invitation.role,
      invitedBy: invitation.invitedBy,
    });
  }

  // Add to public channels
  await Channel.updateMany(
    { workspace: invitation.workspace._id, type: 'channel', isPrivate: false },
    { $addToSet: { members: req.user._id } }
  );

  invitation.status = 'accepted';
  invitation.respondedAt = new Date();
  await invitation.save();

  const existingMembers = await WorkspaceMember.find({ workspace: invitation.workspace._id })
    .select('user')
    .lean();

  await notifyMany(
    existingMembers.map((m) => m.user),
    {
      actor: req.user._id,
      workspace: invitation.workspace._id,
      type: 'member_activity',
      title: 'New member joined',
      message: `${req.user.name} joined "${invitation.workspace.name}".`,
      link: `/workspaces/${invitation.workspace._id}`,
    }
  );

  await logActivity({
    workspace: invitation.workspace._id,
    actor: req.user._id,
    action: 'member.joined',
    targetType: 'member',
    targetId: req.user._id,
    summary: `${req.user.name} joined the workspace as ${invitation.role}`,
  });

  res.json({
    success: true,
    message: `You joined "${invitation.workspace.name}".`,
    data: { workspaceId: invitation.workspace._id, role: invitation.role },
  });
});

export const rejectInvitation = asyncHandler(async (req, res) => {
  const { invitationId } = req.params;
  if (!isValidObjectId(invitationId)) {
    throw new ApiError(400, 'Invalid invitation ID.');
  }

  const invitation = await Invitation.findById(invitationId);
  if (!invitation) throw new ApiError(404, 'Invitation not found.');

  if (invitation.email.toLowerCase() !== req.user.email.toLowerCase()) {
    throw new ApiError(403, 'This invitation was sent to a different email address.');
  }
  if (invitation.status !== 'pending') {
    throw new ApiError(400, `This invitation has already been ${invitation.status}.`);
  }

  invitation.status = 'rejected';
  invitation.respondedAt = new Date();
  await invitation.save();

  res.json({ success: true, message: 'Invitation declined.' });
});

export const revokeInvitation = asyncHandler(async (req, res) => {
  const { invitationId } = req.params;
  const invitation = await Invitation.findOne({
    _id: invitationId,
    workspace: req.workspaceId,
    status: 'pending',
  });
  if (!invitation) throw new ApiError(404, 'Pending invitation not found.');

  invitation.status = 'revoked';
  invitation.respondedAt = new Date();
  await invitation.save();

  res.json({ success: true, message: 'Invitation revoked.' });
});

export const updateMemberRole = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;

  if (!['admin', 'member', 'viewer'].includes(role)) {
    throw new ApiError(400, 'Invalid role. Must be admin, member, or viewer.');
  }

  const target = await WorkspaceMember.findOne({
    workspace: req.workspaceId,
    user: userId,
  }).populate('user', 'name email');

  if (!target) throw new ApiError(404, 'Workspace member not found.');
  if (target.role === 'owner') {
    throw new ApiError(403, 'Cannot change the role of the workspace owner.');
  }
  if (role === 'admin' && req.membership.role !== 'owner') {
    throw new ApiError(403, 'Only the workspace owner can promote members to admin.');
  }
  if (target.role === 'admin' && req.membership.role !== 'owner') {
    throw new ApiError(403, 'Only the workspace owner can modify an admin role.');
  }

  const prevRole = target.role;
  target.role = role;
  await target.save();

  await createNotification({
    recipient: target.user._id,
    actor: req.user._id,
    workspace: req.workspaceId,
    type: 'member_activity',
    title: 'Your workspace role changed',
    message: `${req.user.name} changed your role from ${prevRole} to ${role}.`,
    link: `/workspaces/${req.workspaceId}`,
  });

  await logActivity({
    workspace: req.workspaceId,
    actor: req.user._id,
    action: 'member.role_updated',
    targetType: 'member',
    targetId: target.user._id,
    summary: `${req.user.name} changed ${target.user.name}'s role to ${role}`,
  });

  res.json({
    success: true,
    message: 'Member role updated.',
    data: { member: target },
  });
});

export const removeMember = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const isSelf = String(userId) === String(req.user._id);

  const target = await WorkspaceMember.findOne({
    workspace: req.workspaceId,
    user: userId,
  }).populate('user', 'name email');

  if (!target) throw new ApiError(404, 'Member not found in this workspace.');
  if (target.role === 'owner') {
    throw new ApiError(403, 'The workspace owner cannot be removed. Transfer ownership or delete the workspace.');
  }

  if (!isSelf) {
    if (!['owner', 'admin'].includes(req.membership.role)) {
      throw new ApiError(403, 'Only admins or owners can remove members.');
    }
    if (target.role === 'admin' && req.membership.role !== 'owner') {
      throw new ApiError(403, 'Only the workspace owner can remove an admin.');
    }
  }

  await WorkspaceMember.deleteOne({ _id: target._id });
  await Channel.updateMany(
    { workspace: req.workspaceId, type: 'channel' },
    { $pull: { members: userId } }
  );
  await Project.updateMany(
    { workspace: req.workspaceId },
    { $pull: { members: userId } }
  );

  await logActivity({
    workspace: req.workspaceId,
    actor: req.user._id,
    action: isSelf ? 'member.left' : 'member.removed',
    targetType: 'member',
    targetId: target.user._id,
    summary: isSelf
      ? `${req.user.name} left the workspace`
      : `${req.user.name} removed ${target.user.name} from the workspace`,
  });

  res.json({
    success: true,
    message: isSelf ? 'You have left the workspace.' : 'Member removed from workspace.',
  });
});
