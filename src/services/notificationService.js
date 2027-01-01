import { Notification } from '../models/Notification.js';

let ioInstance = null;

export function setNotificationSocket(io) {
  ioInstance = io;
}

export async function createNotification({
  recipient,
  actor = null,
  workspace = null,
  type,
  title,
  message,
  link = '',
  metadata = {},
}) {
  if (!recipient) return null;
  if (actor && String(recipient) === String(actor)) return null;

  try {
    const notification = await Notification.create({
      recipient,
      actor,
      workspace,
      type,
      title: String(title || '').slice(0, 140),
      message: String(message || '').slice(0, 400),
      link,
      metadata,
    });

    const populated = await Notification.findById(notification._id)
      .populate('actor', 'name email avatarUrl')
      .populate('workspace', 'name slug accentColor')
      .lean();

    if (ioInstance) {
      ioInstance.to(`user:${recipient}`).emit('notification:new', populated);
      const unreadCount = await Notification.countDocuments({
        recipient,
        isRead: false,
      });
      ioInstance.to(`user:${recipient}`).emit('notification:count', { unreadCount });
    }

    return populated;
  } catch (err) {
    console.error('[NotificationService] Failed to create notification:', err.message);
    return null;
  }
}

export async function notifyMany(recipients, payload) {
  const uniqueIds = Array.from(
    new Set(
      (recipients || [])
        .map((r) => String(r))
        .filter((id) => id && (!payload.actor || id !== String(payload.actor)))
    )
  );

  return Promise.all(uniqueIds.map((recipient) => createNotification({ ...payload, recipient })));
}
