import { Router } from 'express';
import { body } from 'express-validator';
import {
  listProjects,
  createProject,
  getProjectById,
  updateProject,
  deleteProject,
} from '../controllers/projectController.js';
import { protect } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { PROJECT_PRIORITIES, PROJECT_STATUSES } from '../models/Project.js';

const router = Router({ mergeParams: true });
router.use(protect);

router.get('/workspaces/:workspaceId/projects', requireWorkspaceRole('viewer'), listProjects);

router.post(
  '/workspaces/:workspaceId/projects',
  requireWorkspaceRole('member'),
  [
    body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Project name must be 2–100 characters.'),
    body('key').optional().trim().isLength({ max: 10 }),
    body('description').optional().trim().isLength({ max: 1500 }),
    body('status').optional().isIn(PROJECT_STATUSES),
    body('priority').optional().isIn(PROJECT_PRIORITIES),
    body('deadline').optional({ nullable: true }).isISO8601().withMessage('Deadline must be a valid date.'),
    body('members').optional().isArray(),
    body('tags').optional().isArray(),
  ],
  validate,
  createProject
);

router.get('/workspaces/:workspaceId/projects/:projectId', requireWorkspaceRole('viewer'), getProjectById);

router.patch(
  '/workspaces/:workspaceId/projects/:projectId',
  requireWorkspaceRole('member'),
  [
    body('name').optional().trim().isLength({ min: 2, max: 100 }),
    body('description').optional().trim().isLength({ max: 1500 }),
    body('status').optional().isIn(PROJECT_STATUSES),
    body('priority').optional().isIn(PROJECT_PRIORITIES),
    body('progress').optional().isInt({ min: 0, max: 100 }).toInt(),
    body('deadline').optional({ nullable: true }).custom((val) => {
      if (val === null || val === '') return true;
      return !Number.isNaN(Date.parse(val));
    }),
  ],
  validate,
  updateProject
);

router.delete(
  '/workspaces/:workspaceId/projects/:projectId',
  requireWorkspaceRole('admin'),
  deleteProject
);

export default router;
