import { Router } from 'express';
import { body } from 'express-validator';
import {
  listDocuments,
  createDocument,
  getDocumentById,
  updateDocument,
  updateDocumentPermissions,
  getSharedDocument,
  listVersions,
  createVersionSnapshot,
  restoreVersion,
  deleteDocument,
} from '../controllers/documentController.js';
import { protect } from '../middleware/auth.js';
import { requireDocumentAccess, requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Public link-shared read-only endpoint
router.get('/documents/shared/:shareToken', getSharedDocument);

router.use(protect);

router.get('/workspaces/:workspaceId/documents', requireWorkspaceRole('viewer'), listDocuments);
router.post(
  '/workspaces/:workspaceId/documents',
  requireWorkspaceRole('member'),
  [
    body('title').optional().trim().isLength({ min: 1, max: 160 }),
    body('content').optional().isString(),
    body('visibility').optional().isIn(['workspace', 'restricted']),
    body('workspacePermission').optional().isIn(['edit', 'view']),
  ],
  validate,
  createDocument
);

router.get('/documents/:docId', requireDocumentAccess('view'), getDocumentById);
router.patch(
  '/documents/:docId',
  requireDocumentAccess('edit'),
  [
    body('title').optional().trim().isLength({ min: 1, max: 160 }),
    body('content').optional().isString(),
    body('baseVersion').optional().isInt({ min: 1 }),
  ],
  validate,
  updateDocument
);
router.patch(
  '/documents/:docId/permissions',
  requireDocumentAccess('manage'),
  [
    body('visibility').optional().isIn(['workspace', 'restricted']),
    body('workspacePermission').optional().isIn(['edit', 'view']),
    body('shareLinkPermission').optional().isIn(['view', 'edit']),
    body('isShareLinkEnabled').optional().isBoolean(),
    body('permissions').optional().isArray(),
  ],
  validate,
  updateDocumentPermissions
);
router.delete('/documents/:docId', requireDocumentAccess('manage'), deleteDocument);

router.get('/documents/:docId/versions', requireDocumentAccess('view'), listVersions);
router.post(
  '/documents/:docId/versions',
  requireDocumentAccess('edit'),
  [body('summary').optional().trim().isLength({ max: 240 })],
  validate,
  createVersionSnapshot
);
router.post(
  '/documents/:docId/versions/:versionId/restore',
  requireDocumentAccess('edit'),
  restoreVersion
);

export default router;
