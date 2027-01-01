import { Router } from 'express';
import { body } from 'express-validator';
import {
  listWorkspaces,
  createWorkspace,
  getWorkspaceDetails,
  updateWorkspace,
  deleteWorkspace,
  listMembers,
  inviteMember,
  listMyInvitations,
  acceptInvitation,
  rejectInvitation,
  revokeInvitation,
  updateMemberRole,
  removeMember,
} from '../controllers/workspaceController.js';
import { protect } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.use(protect);

// Invitation actions for the signed-in user
router.get('/invitations/mine', listMyInvitations);
router.post('/invitations/:invitationId/accept', acceptInvitation);
router.post('/invitations/:invitationId/reject', rejectInvitation);

// Workspace CRUD
router.get('/', listWorkspaces);
router.post(
  '/',
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Workspace name must be 2–80 characters.'),
    body('description').optional().trim().isLength({ max: 400 }),
    body('accentColor')
      .optional()
      .matches(/^#[0-9a-fA-F]{6}$/)
      .withMessage('Invalid hex accent color.'),
  ],
  validate,
  createWorkspace
);

router.get('/:workspaceId', requireWorkspaceRole('viewer'), getWorkspaceDetails);
router.patch(
  '/:workspaceId',
  requireWorkspaceRole('admin'),
  [
    body('name').optional().trim().isLength({ min: 2, max: 80 }),
    body('description').optional().trim().isLength({ max: 400 }),
    body('accentColor').optional().matches(/^#[0-9a-fA-F]{6}$/),
  ],
  validate,
  updateWorkspace
);
router.delete('/:workspaceId', requireWorkspaceRole('owner'), deleteWorkspace);

// Members & invitations
router.get('/:workspaceId/members', requireWorkspaceRole('viewer'), listMembers);
router.post(
  '/:workspaceId/invitations',
  requireWorkspaceRole('member'),
  [
    body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email address.'),
    body('role').optional().isIn(['admin', 'member', 'viewer']),
  ],
  validate,
  inviteMember
);
router.delete(
  '/:workspaceId/invitations/:invitationId',
  requireWorkspaceRole('admin'),
  revokeInvitation
);
router.patch(
  '/:workspaceId/members/:userId/role',
  requireWorkspaceRole('admin'),
  [body('role').isIn(['admin', 'member', 'viewer']).withMessage('Role must be admin, member, or viewer.')],
  validate,
  updateMemberRole
);
router.delete('/:workspaceId/members/:userId', requireWorkspaceRole('viewer'), removeMember);

export default router;
