import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { ForbiddenError } from '@errors/AppError';
import { OrganizationRepository } from '../modules/organization/organization.repository';
import { getRole, UserRole, workspaceMembershipRole } from './rbac.middleware';

export interface OrganizationContext {
  organizationId: string;
  roleKey: UserRole;
}

interface WorkspaceGym extends OrganizationContext {
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      organizationContext?: OrganizationContext;
      workspaceGyms?: WorkspaceGym[];
    }
  }
}

const organizations = new OrganizationRepository(supabaseAdmin);

export const resolveTenant = (options: {
  organizationParam?: string;
  allowPlatformScope?: boolean;
  preferTenant?: boolean;
  includeGymChoices?: boolean;
} = {}) => {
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
      if (role === 'Demo User') throw new ForbiddenError('Staff access is required');

      if (role === 'Platform Super Admin') {
        if (requestedOrgId) {
          if (!(await organizations.findById(requestedOrgId))) {
            throw new ForbiddenError('Requested organization is unavailable');
          }
          req.organizationContext = { organizationId: requestedOrgId, roleKey: role };
          if (!options.includeGymChoices) return next();
        }
        if (!requestedOrgId && options.allowPlatformScope && !options.preferTenant) return next();
      }

      const { memberships, ownedOrganizations } = await organizations.getAuthorizationMemberships(req.user.id);
      const orgRoles = new Map<string, UserRole>();
      for (const membership of memberships) {
        if (membership.status !== 'active') continue;
        const memberRole = workspaceMembershipRole(membership.role);
        if (memberRole) orgRoles.set(membership.organization_id, memberRole);
      }
      for (const organization of ownedOrganizations) {
        orgRoles.set(organization.id, 'Organization Owner');
      }
      if (role === 'Platform Super Admin' && requestedOrgId) orgRoles.set(requestedOrgId, role);

      const available = [...orgRoles.keys()].sort();
      const organizationId = requestedOrgId ?? available.find(id => orgRoles.get(id) === 'Organization Owner') ?? available[0];
      const tenantRole = organizationId && orgRoles.get(organizationId);
      if (!organizationId || !tenantRole) {
        if (role === 'Platform Super Admin' && options.allowPlatformScope && !requestedOrgId) return next();
        throw new ForbiddenError('Active staff access is required for the requested organization');
      }

      req.organizationContext = {
        organizationId,
        roleKey: role === 'Platform Super Admin' ? role : tenantRole,
      };
      if (options.includeGymChoices) {
        const gyms = await organizations.getWorkspaceGymNames(available);
        if (!gyms.some(gym => gym.id === organizationId)) {
          throw new ForbiddenError('Requested organization is unavailable');
        }
        req.workspaceGyms = gyms.map(gym => ({
          organizationId: gym.id,
          name: gym.name,
          roleKey: role === 'Platform Super Admin' ? role : orgRoles.get(gym.id)!,
        })).sort((left, right) => left.name?.localeCompare(right.name ?? '') || left.organizationId.localeCompare(right.organizationId));
      }
      next();
    } catch (error) {
      next(error);
    }
  };
};

export const tenantMiddleware = resolveTenant();
