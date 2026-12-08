import { Router } from 'express';
import { notificationController } from './notification.controller';
import { requireAuth } from '@middleware/auth';
import { tenantMiddleware } from '@middleware/tenant.middleware';
import { OWNER_WORKSPACE_ROLES, requireRoles } from '@middleware/rbac.middleware';

export const orgNotificationRouter = Router();
orgNotificationRouter.use(requireAuth, tenantMiddleware, requireRoles(OWNER_WORKSPACE_ROLES));

orgNotificationRouter.get('/attention', notificationController.getAttentionSummary);
orgNotificationRouter.get('/unread-count', notificationController.getUnreadCount);
orgNotificationRouter.post('/mark-all-read', notificationController.markAllAsRead);
orgNotificationRouter.patch('/:id/read', notificationController.markAsRead);
orgNotificationRouter.get('/', notificationController.listNotifications);
