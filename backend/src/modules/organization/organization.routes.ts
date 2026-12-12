import { Router } from 'express';
import { requireAuth } from '@middleware/auth';
import { resolveTenant, tenantMiddleware } from '@middleware/tenant.middleware';
import { OWNER_WORKSPACE_ROLES, requireRoles } from '@middleware/rbac.middleware';
import {
  listOrganizations, getOrganizationDetails, getOrganizationOverview, getOrganizationLocations,
  getOrganizationMembers, getOrganizationMemberDetail, getOrganizationBranding,
  getOrganizationStaff, inviteStaff, acceptInvitation, updateMemberRole,
} from './organization.controller';
import { orgNotificationRouter } from '../notification/notification.routes';
import { getCurrentGymPlan, recordGymPlanMonth } from './gymPlan.controller';
import { registerMemberOnboarding } from './memberOnboarding.controller';
import { registerMemberFees } from './memberFees.controller';
import { registerMemberPlans } from './memberPlans.controller';
import { downloadGymExport } from './gymExport.controller';
import { registerOrganizationStaff } from './organizationStaff.controller';
import { registerGymMembershipRenewal } from './gymMembershipRenewal.controller';
import { registerGymMemberCommunications } from './gymMemberCommunications.controller';
import { registerMemberPortalOwnerRoutes } from './memberPortal.routes';

export const organizationRouter = Router();
const owner = requireRoles(OWNER_WORKSPACE_ROLES);
const current = Router();
const selected = Router({ mergeParams: true });

organizationRouter.use('/current/notifications', orgNotificationRouter);
organizationRouter.use(requireAuth);
registerOrganizationStaff(current, organizationRouter);
registerMemberPlans(organizationRouter);
organizationRouter.post('/invitations/accept', acceptInvitation);
organizationRouter.get('/', resolveTenant({ allowPlatformScope: true }), owner, listOrganizations);
organizationRouter.get('/branding', tenantMiddleware, owner, getOrganizationBranding);

organizationRouter.use('/current', tenantMiddleware, owner, current);
registerMemberOnboarding(current);
registerMemberPortalOwnerRoutes(current);
registerGymMembershipRenewal(current);
registerGymMemberCommunications(current);
registerMemberFees(current);
current.get('/', getOrganizationDetails);
current.get('/overview', getOrganizationOverview);
current.get('/exports/:dataset', downloadGymExport);
current.get('/members', getOrganizationMembers);
current.get('/members/:memberId', getOrganizationMemberDetail);
current.get('/staff', getOrganizationStaff);
current.get('/plan', getCurrentGymPlan);
current.post('/invitations', inviteStaff);
current.patch('/members/:userId/role', updateMemberRole);

organizationRouter.use('/:id', resolveTenant({ organizationParam: 'id' }), owner, selected);
registerMemberOnboarding(selected);
registerMemberFees(selected);
selected.get('/', getOrganizationDetails);
selected.get('/locations', getOrganizationLocations);
selected.get('/exports/:dataset', downloadGymExport);
selected.get('/members', getOrganizationMembers);
selected.get('/members/:memberId', getOrganizationMemberDetail);
selected.get('/plan', getCurrentGymPlan);
selected.post('/plan-periods', requireRoles(['Platform Super Admin']), recordGymPlanMonth);
