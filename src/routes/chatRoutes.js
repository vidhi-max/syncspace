import { Router } from 'express';
import { body } from 'express-validator';
import {
  listChannels,
  createChannel,
  getOrCreateDirectChannel,
  listMessages,
  sendMessage,
  editMessage,
  deleteMessage,
  markChannelRead,
} from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { uploadChatFile, } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';

const router = Router();
router.use(protect);

router.get('/workspaces/:workspaceId/channels', requireWorkspaceRole('viewer'), listChannels);
router.post(
  '/workspaces/:workspaceId/channels',
  requireWorkspaceRole('member'),
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Channel name must be 2–60 characters.'),
    body('description').optional().trim().isLength({ max: 240 }),
    body('isPrivate').optional().isBoolean(),
    body('members').optional().isArray(),
  ],
  validate,
  createChannel
);
router.post(
  '/workspaces/:workspaceId/direct',
  requireWorkspaceRole('viewer'),
  [body('targetUserId').notEmpty().withMessage('Recipient user ID is required.')],
  validate,
  getOrCreateDirectChannel
);

router.get('/channels/:channelId/messages', listMessages);
router.post(
  '/channels/:channelId/messages',
  uploadLimiter,
  uploadChatFile.single('file'),
  sendMessage
);
router.post('/channels/:channelId/read', markChannelRead);

router.patch(
  '/messages/:messageId',
  [body('content').trim().isLength({ min: 1, max: 4000 }).withMessage('Message content is required.')],
  validate,
  editMessage
);
router.delete('/messages/:messageId', deleteMessage);

export default router;
