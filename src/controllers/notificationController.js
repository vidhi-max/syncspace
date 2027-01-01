import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { isValidObjectId } from '../middleware/rbac.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { unreadOnly, type } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 25);

  const filter = { recipient: req.user._id };
  if (unreadOnly === 'true') filter.isRead = false;
  if (type) filter.type = type;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .populate('actor', 'name email avatarUrl')
      .populate('workspace', 'name slug accentColor')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);

  res.json({
    success: true,
    data: {
      notifications,
      unreadCount,
      pagination: buildPaginationMeta(total, page, limit),
    },
  });
});

export const markAsRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid notification ID.');

  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipient: req.user._id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );

  if (!notification) throw new ApiError(404, 'Notification not found.');

  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });

  res.json({ success: true, data: { notification, unreadCount } });
});

export const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  res.json({
    success: true,
    message: 'All notifications marked as read.',
    data: { unreadCount: 0 },
  });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid notification ID.');

  const deleted = await Notification.findOneAndDelete({
    _id: id,
    recipient: req.user._id,
  });
  if (!deleted) throw new ApiError(404, 'Notification not found.');

  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });

  res.json({ success: true, data: { unreadCount } });
});
