import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { Project } from '../models/Project.js';
import { Document } from '../models/Document.js';
import { Channel } from '../models/Channel.js';
import { Message } from '../models/Message.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Invitation } from '../models/Invitation.js';
import { Notification } from '../models/Notification.js';
import { Resource } from '../models/Resource.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getDashboardSummary = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const memberships = await WorkspaceMember.find({ user: userId })
    .populate('workspace', 'name slug accentColor description')
    .lean();

  const validMemberships = memberships.filter((m) => m.workspace);
  const workspaceIds = validMemberships.map((m) => m.workspace._id);

  const now = new Date();
  const next30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const [
    activeProjectsCount,
    documentsCount,
    resourcesCount,
    recentDocuments,
    recentActivity,
    upcomingDeadlines,
    activeProjectsList,
    userChannels,
    pendingInvitations,
    unreadNotifications,
  ] = await Promise.all([
    Project.countDocuments({
      workspace: { $in: workspaceIds },
      status: { $in: ['planning', 'active'] },
    }),
    Document.countDocuments({ workspace: { $in: workspaceIds } }),
    Resource.countDocuments({ workspace: { $in: workspaceIds } }),
    Document.find({ workspace: { $in: workspaceIds } })
      .select('title workspace project version lastEditedBy lastSavedAt updatedAt')
      .populate('workspace', 'name accentColor')
      .populate('project', 'name key')
      .populate('lastEditedBy', 'name avatarUrl')
      .sort({ updatedAt: -1 })
      .limit(6)
      .lean(),
    ActivityLog.find({ workspace: { $in: workspaceIds } })
      .populate('actor', 'name avatarUrl')
      .populate('workspace', 'name accentColor')
      .sort({ createdAt: -1 })
      .limit(12)
      .lean(),
    Project.find({
      workspace: { $in: workspaceIds },
      status: { $nin: ['completed', 'archived'] },
      deadline: { $gte: now, $lte: next30Days },
    })
      .populate('workspace', 'name accentColor')
      .sort({ deadline: 1 })
      .limit(6)
      .lean(),
    Project.find({
      workspace: { $in: workspaceIds },
      status: { $ne: 'archived' },
    })
      .populate('workspace', 'name accentColor')
      .populate('members', 'name avatarUrl')
      .sort({ updatedAt: -1 })
      .limit(6)
      .lean(),
    Channel.find({
      workspace: { $in: workspaceIds },
      $or: [
        { type: 'channel', isPrivate: false },
        { members: userId },
      ],
    })
      .select('_id')
      .lean(),
    Invitation.find({
      email: req.user.email.toLowerCase(),
      status: 'pending',
      expiresAt: { $gt: now },
    })
      .populate('workspace', 'name accentColor description')
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean(),
    Notification.countDocuments({ recipient: userId, isRead: false }),
  ]);

  const channelIds = userChannels.map((c) => c._id);
  const unreadMessages = channelIds.length
    ? await Message.countDocuments({
        channel: { $in: channelIds },
        sender: { $ne: userId },
        isDeleted: false,
        readBy: { $ne: userId },
      })
    : 0;

  res.json({
    success: true,
    data: {
      metrics: {
        totalWorkspaces: workspaceIds.length,
        activeProjects: activeProjectsCount,
        totalDocuments: documentsCount,
        unreadMessages,
        unreadNotifications,
        sharedResources: resourcesCount,
      },
      workspaces: validMemberships.map((m) => ({
        ...m.workspace,
        role: m.role,
      })),
      activeProjects: activeProjectsList,
      recentDocuments,
      recentActivity,
      upcomingDeadlines,
      pendingInvitations,
    },
  });
});
