import { Channel } from '../models/Channel.js';
import { Message } from '../models/Message.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { Resource } from '../models/Resource.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { escapeRegex } from '../utils/slug.js';
import { isValidObjectId } from '../middleware/rbac.js';
import { notifyMany } from '../services/notificationService.js';
import { logActivity } from '../services/activityService.js';

let ioRef = null;
export function setChatSocket(io) {
  ioRef = io;
}

async function ensureChannelAccess(channelId, userId) {
  if (!isValidObjectId(channelId)) {
    throw new ApiError(400, 'Invalid channel identifier.');
  }
  const channel = await Channel.findById(channelId);
  if (!channel) throw new ApiError(404, 'Channel not found.');

  const membership = await WorkspaceMember.findOne({
    workspace: channel.workspace,
    user: userId,
  }).lean();

  if (!membership) {
    throw new ApiError(403, 'You do not have access to this workspace.');
  }

  const isMember = channel.members.some((m) => String(m) === String(userId));
  if (channel.type === 'direct' && !isMember) {
    throw new ApiError(403, 'You are not a participant in this direct message.');
  }
  if (channel.isPrivate && !isMember && !['owner', 'admin'].includes(membership.role)) {
    throw new ApiError(403, 'This channel is private.');
  }

  return { channel, membership };
}

export const listChannels = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const isPrivileged = ['owner', 'admin'].includes(req.membership.role);

  const channelFilter = {
    workspace: req.workspaceId,
    $or: [
      { type: 'channel', isPrivate: false },
      { members: userId },
      ...(isPrivileged ? [{ type: 'channel' }] : []),
    ],
  };

  const channels = await Channel.find(channelFilter)
    .populate('members', 'name email avatarUrl isOnline lastSeenAt jobTitle')
    .sort({ isDefault: -1, lastMessageAt: -1 })
    .lean();

  const channelIds = channels.map((c) => c._id);
  const unreadAgg = channelIds.length
    ? await Message.aggregate([
        {
          $match: {
            channel: { $in: channelIds },
            sender: { $ne: userId },
            isDeleted: false,
            readBy: { $ne: userId },
          },
        },
        { $group: { _id: '$channel', count: { $sum: 1 } } },
      ])
    : [];

  const unreadMap = Object.fromEntries(unreadAgg.map((r) => [String(r._id), r.count]));

  const enriched = channels.map((c) => ({
    ...c,
    unreadCount: unreadMap[String(c._id)] || 0,
  }));

  res.json({ success: true, data: { channels: enriched } });
});

export const createChannel = asyncHandler(async (req, res) => {
  const { name, description, isPrivate, members = [], project } = req.body;
  const cleanName = String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  if (!cleanName || cleanName.length < 2) {
    throw new ApiError(400, 'Channel name must contain at least 2 alphanumeric characters.');
  }

  const existing = await Channel.findOne({
    workspace: req.workspaceId,
    type: 'channel',
    name: cleanName,
  });
  if (existing) {
    throw new ApiError(409, `Channel #${cleanName} already exists in this workspace.`);
  }

  const allWorkspaceMembers = await WorkspaceMember.find({ workspace: req.workspaceId })
    .select('user')
    .lean();
  const validSet = new Set(allWorkspaceMembers.map((m) => String(m.user)));

  const channelMembers = isPrivate
    ? Array.from(
        new Set([String(req.user._id), ...members.map(String).filter((id) => validSet.has(id))])
      )
    : allWorkspaceMembers.map((m) => m.user);

  const channel = await Channel.create({
    workspace: req.workspaceId,
    name: cleanName,
    description: (description || '').trim(),
    type: 'channel',
    isPrivate: Boolean(isPrivate),
    members: channelMembers,
    project: project && isValidObjectId(project) ? project : null,
    createdBy: req.user._id,
  });

  const populated = await Channel.findById(channel._id)
    .populate('members', 'name email avatarUrl isOnline lastSeenAt jobTitle')
    .lean();

  if (ioRef) {
    ioRef.to(`workspace:${req.workspaceId}`).emit('channel:created', {
      ...populated,
      unreadCount: 0,
    });
  }

  await logActivity({
    workspace: req.workspaceId,
    actor: req.user._id,
    action: 'channel.created',
    targetType: 'channel',
    targetId: channel._id,
    summary: `${req.user.name} created channel #${cleanName}`,
  });

  res.status(201).json({
    success: true,
    message: `Channel #${cleanName} created.`,
    data: { channel: { ...populated, unreadCount: 0 } },
  });
});

export const getOrCreateDirectChannel = asyncHandler(async (req, res) => {
  const { targetUserId } = req.body;
  if (!isValidObjectId(targetUserId)) {
    throw new ApiError(400, 'Invalid recipient user ID.');
  }
  if (String(targetUserId) === String(req.user._id)) {
    throw new ApiError(400, 'Cannot start a direct message with yourself.');
  }

  const targetMembership = await WorkspaceMember.findOne({
    workspace: req.workspaceId,
    user: targetUserId,
  }).lean();
  if (!targetMembership) {
    throw new ApiError(404, 'User is not a member of this workspace.');
  }

  let channel = await Channel.findOne({
    workspace: req.workspaceId,
    type: 'direct',
    members: { $all: [req.user._id, targetUserId], $size: 2 },
  }).populate('members', 'name email avatarUrl isOnline lastSeenAt jobTitle');

  if (!channel) {
    channel = await Channel.create({
      workspace: req.workspaceId,
      type: 'direct',
      isPrivate: true,
      members: [req.user._id, targetUserId],
      createdBy: req.user._id,
    });
    channel = await Channel.findById(channel._id).populate(
      'members',
      'name email avatarUrl isOnline lastSeenAt jobTitle'
    );
  }

  res.json({
    success: true,
    data: { channel: { ...channel.toJSON(), unreadCount: 0 } },
  });
});

export const listMessages = asyncHandler(async (req, res) => {
  const { channelId } = req.params;
  await ensureChannelAccess(channelId, req.user._id);

  const { page, limit, skip } = parsePagination(req.query, 40, 100);
  const filter = { channel: channelId };

  if (req.query.search && String(req.query.search).trim()) {
    filter.content = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
    filter.isDeleted = false;
  }

  const [messagesDesc, total] = await Promise.all([
    Message.find(filter)
      .populate('sender', 'name email avatarUrl jobTitle isOnline')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Message.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      messages: messagesDesc.reverse(),
      pagination: buildPaginationMeta(total, page, limit),
    },
  });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const { channelId } = req.params;
  const { channel } = await ensureChannelAccess(channelId, req.user._id);

  const content = String(req.body.content || '').trim();
  const sharedLinkUrl = String(req.body.sharedLinkUrl || '').trim();
  const sharedLinkTitle = String(req.body.sharedLinkTitle || '').trim();

  if (!content && !req.file && !sharedLinkUrl) {
    throw new ApiError(400, 'Message cannot be empty.');
  }

  const attachments = [];
  if (req.file) {
    const resource = await Resource.create({
      workspace: channel.workspace,
      project: channel.project || null,
      title: req.file.originalname,
      description: `Shared in ${channel.type === 'direct' ? 'direct message' : `#${channel.name}`}`,
      kind: 'file',
      originalName: req.file.originalname,
      storedName: req.file.filename,
      folder: 'chat',
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedBy: req.user._id,
    });

    attachments.push({
      originalName: req.file.originalname,
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      resourceId: resource._id,
    });
  }

  let sharedLink = { url: '', title: '' };
  if (sharedLinkUrl) {
    try {
      const parsed = new URL(sharedLinkUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Invalid protocol');
      }
      sharedLink = {
        url: parsed.toString(),
        title: sharedLinkTitle || parsed.hostname,
      };
    } catch {
      throw new ApiError(400, 'Shared link must be a valid http(s) URL.');
    }
  }

  const message = await Message.create({
    workspace: channel.workspace,
    channel: channel._id,
    sender: req.user._id,
    content,
    attachments,
    sharedLink,
    readBy: [req.user._id],
  });

  const preview =
    content || (attachments.length ? `📎 ${attachments[0].originalName}` : `🔗 ${sharedLink.title}`);
  channel.lastMessageAt = new Date();
  channel.lastMessagePreview = preview.slice(0, 140);
  await channel.save();

  const populated = await Message.findById(message._id)
    .populate('sender', 'name email avatarUrl jobTitle isOnline')
    .lean();

  if (ioRef) {
    ioRef.to(`channel:${channel._id}`).emit('message:new', populated);
    ioRef.to(`workspace:${channel.workspace}`).emit('channel:activity', {
      channelId: String(channel._id),
      lastMessageAt: channel.lastMessageAt,
      lastMessagePreview: channel.lastMessagePreview,
      senderId: String(req.user._id),
    });
  }

  // Push notifications to DM recipient or private channel members
  const recipients =
    channel.type === 'direct'
      ? channel.members
      : channel.isPrivate
      ? channel.members
      : [];

  if (recipients.length > 0) {
    await notifyMany(recipients, {
      actor: req.user._id,
      workspace: channel.workspace,
      type: 'new_message',
      title:
        channel.type === 'direct'
          ? `New message from ${req.user.name}`
          : `New message in #${channel.name}`,
      message: preview.slice(0, 140),
      link: `/workspaces/${channel.workspace}/chat?channel=${channel._id}`,
      metadata: { channelId: channel._id, messageId: message._id },
    });
  }

  res.status(201).json({
    success: true,
    data: { message: populated },
  });
});

export const editMessage = asyncHandler(async (req, res) => {
  const { messageId } = req.params;
  const content = String(req.body.content || '').trim();
  if (!content) throw new ApiError(400, 'Message content cannot be empty.');

  const message = await Message.findById(messageId);
  if (!message || message.isDeleted) throw new ApiError(404, 'Message not found.');
  if (String(message.sender) !== String(req.user._id)) {
    throw new ApiError(403, 'You can only edit your own messages.');
  }

  message.content = content;
  message.editedAt = new Date();
  await message.save();

  const populated = await Message.findById(message._id)
    .populate('sender', 'name email avatarUrl jobTitle isOnline')
    .lean();

  if (ioRef) {
    ioRef.to(`channel:${message.channel}`).emit('message:updated', populated);
  }

  res.json({ success: true, data: { message: populated } });
});

export const deleteMessage = asyncHandler(async (req, res) => {
  const { messageId } = req.params;
  const message = await Message.findById(messageId);
  if (!message) throw new ApiError(404, 'Message not found.');

  const membership = await WorkspaceMember.findOne({
    workspace: message.workspace,
    user: req.user._id,
  }).lean();

  const canDelete =
    String(message.sender) === String(req.user._id) ||
    (membership && ['owner', 'admin'].includes(membership.role));

  if (!canDelete) {
    throw new ApiError(403, 'You do not have permission to delete this message.');
  }

  message.isDeleted = true;
  message.deletedAt = new Date();
  message.content = '';
  message.attachments = [];
  message.sharedLink = { url: '', title: '' };
  await message.save();

  if (ioRef) {
    ioRef.to(`channel:${message.channel}`).emit('message:deleted', {
      messageId: String(message._id),
      channelId: String(message.channel),
    });
  }

  res.json({ success: true, message: 'Message deleted.' });
});

export const markChannelRead = asyncHandler(async (req, res) => {
  const { channelId } = req.params;
  await ensureChannelAccess(channelId, req.user._id);

  await Message.updateMany(
    {
      channel: channelId,
      sender: { $ne: req.user._id },
      readBy: { $ne: req.user._id },
    },
    { $addToSet: { readBy: req.user._id } }
  );

  if (ioRef) {
    ioRef.to(`channel:${channelId}`).emit('message:read', {
      channelId: String(channelId),
      userId: String(req.user._id),
    });
  }

  res.json({ success: true, message: 'Channel marked as read.' });
});
