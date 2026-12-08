import { Router } from 'express';
import { requireAuth } from '@middleware/auth';
import { tenantMiddleware } from '@middleware/tenant.middleware';
import { OWNER_WORKSPACE_ROLES, STAFF_WORKSPACE_ROLES, requireRoles } from '@middleware/rbac.middleware';
import {
  getTrainers,
  getTrainerDetail,
  assignMember,
  removeAssignment,
} from './trainer.controller';

export const trainerRouter = Router();

trainerRouter.use(requireAuth);
trainerRouter.use(tenantMiddleware);

// Owners and platform administrators can view the gym's trainer roster.
trainerRouter.get(
  '/',
  requireRoles(OWNER_WORKSPACE_ROLES),
  getTrainers
);

// A trainer can view only their own assignments.
trainerRouter.get(
  '/:trainerUserId',
  requireRoles(STAFF_WORKSPACE_ROLES),
  getTrainerDetail
);

trainerRouter.post(
  '/assignments',
  requireRoles(OWNER_WORKSPACE_ROLES),
  assignMember
);

trainerRouter.delete(
  '/assignments/:assignmentId',
  requireRoles(OWNER_WORKSPACE_ROLES),
  removeAssignment
);
