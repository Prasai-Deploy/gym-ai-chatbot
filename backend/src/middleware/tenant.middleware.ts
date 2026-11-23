import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError } from '@errors/AppError';
import { OrganizationRepository } from '../modules/organization/organization.repository';
import { getRole, UserRole } from './rbac.middleware';

export interface OrganizationContext {
  organizationId: string;
  roleKey: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      organizationContext?: OrganizationContext;
    }
  }
}

const organizations = new OrganizationRepository(supabaseAdmin);

const tenantRoles: ReadonlyMap<string, UserRole> = new Map([
  ['organization owner', 'Organization Owner'],
  ['gym owner', 'Organization Owner'],
  ['owner', 'Organization Owner'],
  ['gym manager', 'Gym Manager'],
  ['gym_manager', 'Gym Manager'],
  ['manager', 'Gym Manager'],
  ['front desk', 'Front Desk'],
  ['front_desk', 'Front Desk'],
  ['trainer', 'Trainer'],
  ['nutritionist', 'Nutritionist'],
  ['member', 'Member'],
  ['demo user', 'Demo User'],
]);

export const resolveTenant = (options: { organizationParam?: string; allowPlatformScope?: boolean } = {}) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.user?.id) throw new ForbiddenError('Authenticated organization context is required');

      const selectors = [
        options.organizationParam ? req.params[options.organizationParam] : undefined,
        req.headers['x-organization-id'],
        req.query?.organization_id,
        req.body?.organization_id,
      ].filter((value) => value !== undefined);
      if (selectors.some((value) => typeof value !== 'string' || !value.trim())) {
        throw new ForbiddenError('Invalid organization selector');
      }
      const ids = new Set(selectors.map((value: string) => value.trim().toLowerCase()));
      if (ids.size > 1) throw new ForbiddenError('Conflicting organization selectors');
      const [requestedOrgId] = ids;
      const role = getRole(req);

      if (role === 'Platform Super Admin') {
        if (requestedOrgId) {
          if (!(await organizations.findById(requestedOrgId))) {
            throw new ForbiddenError('Requested organization is unavailable');
          }
          req.organizationContext = { organizationId: requestedOrgId, roleKey: role };
          return next();
        }
        if (options.allowPlatformScope) return next();
      }

      const { memberships, ownedOrganizations } = await organizations.getAuthorizationMemberships(req.user.id);
      const orgRoles = new Map<string, UserRole>();
      for (const membership of memberships) {
        if (membership.status !== 'active') continue;
        const memberRole = tenantRoles.get(membership.role?.trim().toLowerCase()) ?? 'Member';
        orgRoles.set(membership.organization_id, memberRole);
      }
      for (const organization of ownedOrganizations) {
        orgRoles.set(organization.id, 'Organization Owner');
      }

      const organizationId = requestedOrgId ?? orgRoles.keys().next().value;
      const tenantRole = organizationId && orgRoles.get(organizationId);
      if (!organizationId || !tenantRole) {
        throw new ForbiddenError('Access Denied: User does not belong to requested organization or has no active organization');
      }

      req.organizationContext = {
        organizationId,
        roleKey: role === 'Platform Super Admin' || role === 'Demo User' ? role : tenantRole,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
};

export const tenantMiddleware = resolveTenant();
