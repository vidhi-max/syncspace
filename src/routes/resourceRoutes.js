import { Router } from 'express';
import { body } from 'express-validator';
import {
  listResources,
  uploadResource,
  shareLinkResource,
  downloadResource,
  deleteResource,
} from '../controllers/resourceController.js';
import { protect } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { uploadResourceFile } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';

const router = Router();
router.use(protect);

router.get('/workspaces/:workspaceId/resources', requireWorkspaceRole('viewer'), listResources);
router.post(
  '/workspaces/:workspaceId/resources/upload',
  requireWorkspaceRole('member'),
  uploadLimiter,
  uploadResourceFile.single('file'),
  uploadResource
);
router.post(
  '/workspaces/:workspaceId/resources/link',
  requireWorkspaceRole('member'),
  [
    body('title').trim().isLength({ min: 1, max: 160 }).withMessage('Title is required.'),
    body('url').trim().isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Valid http(s) URL is required.'),
    body('description').optional().trim().isLength({ max: 600 }),
  ],
  validate,
  shareLinkResource
);

router.get('/resources/:resourceId/download', downloadResource);
router.delete('/resources/:resourceId', deleteResource);

export default router;
