import { Router } from 'express';
import { requireAuth } from '@middleware/auth';
import { resolveTenant, tenantMiddleware } from '@middleware/tenant.middleware';
import { requireRoles } from '@middleware/rbac.middleware';
import {
  listOrganizations,
  getOrganizationDetails,
  getOrganizationOverview,
  getOrganizationLocations,
  getOrganizationMembers,
  getOrganizationMemberDetail,
  getOrganizationBranding,
  getOrganizationStaff,
  inviteStaff,
  acceptInvitation,
  updateMemberRole,
} from './organization.controller';
import { ORGANIZATION_STAFF_ROLES } from './organization.service';
import { orgNotificationRouter } from '../notification/notification.routes';
import { orgAdvisorRouter } from '../ai/advisor/orgAdvisor.routes';

export const organizationRouter = Router();
const tenantFromPath = resolveTenant({ organizationParam: 'id' });

// Organization In-App Notifications & Attention Sub-router (Phase 8I)
organizationRouter.use('/current/notifications', orgNotificationRouter);

// Organization B2B TRINETRA AI Advisor Sub-router (Phase 8J)
organizationRouter.use('/current/advisor', orgAdvisorRouter);

organizationRouter.use(requireAuth);

organizationRouter.get('/', listOrganizations);
organizationRouter.get('/current', tenantMiddleware, getOrganizationDetails);
organizationRouter.get(
  '/current/overview',
  tenantMiddleware,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  getOrganizationOverview
);
organizationRouter.get(
  '/current/members',
  tenantMiddleware,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  getOrganizationMembers
);
organizationRouter.get(
  '/current/members/:memberId',
  tenantMiddleware,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  getOrganizationMemberDetail
);
organizationRouter.get('/branding', tenantMiddleware, getOrganizationBranding);
organizationRouter.get(
  '/current/staff',
  tenantMiddleware,
  requireRoles(ORGANIZATION_STAFF_ROLES),
  getOrganizationStaff
);
organizationRouter.post(
  '/current/invitations',
  tenantMiddleware,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  inviteStaff
);
organizationRouter.post('/invitations/accept', acceptInvitation);
organizationRouter.patch(
  '/current/members/:userId/role',
  tenantMiddleware,
  requireRoles(['Platform Super Admin', 'Organization Owner']),
  updateMemberRole
);
organizationRouter.get('/:id', tenantFromPath, getOrganizationDetails);
organizationRouter.get('/:id/locations', tenantFromPath, getOrganizationLocations);
organizationRouter.get(
  '/:id/members',
  tenantFromPath,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  getOrganizationMembers
);
organizationRouter.get(
  '/:id/members/:memberId',
  tenantFromPath,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  getOrganizationMemberDetail
);

