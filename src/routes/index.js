import { Router } from 'express';
import authRoutes from './authRoutes.js';
import workspaceRoutes from './workspaceRoutes.js';
import projectRoutes from './projectRoutes.js';
import documentRoutes from './documentRoutes.js';
import chatRoutes from './chatRoutes.js';
import resourceRoutes from './resourceRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import { getSharedDocument } from '../controllers/documentController.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    service: 'SyncSpace API',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// Public read-only shared document link (explicitly before any router-level auth)
router.get('/documents/shared/:shareToken', getSharedDocument);

router.use('/auth', authRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/workspaces', workspaceRoutes);
router.use('/notifications', notificationRoutes);
router.use('/', projectRoutes);
router.use('/', documentRoutes);
router.use('/', chatRoutes);
router.use('/', resourceRoutes);

export default router;
