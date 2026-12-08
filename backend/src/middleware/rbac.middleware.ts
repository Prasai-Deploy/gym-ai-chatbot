import { Request, Response, NextFunction } from 'express';
import { AuthError, ForbiddenError } from '@errors/AppError';

export type UserRole =
  | 'Platform Super Admin'
  | 'Organization Owner'
  | 'Gym Manager'
  | 'Front Desk'
  | 'Trainer'
  | 'Nutritionist'
  | 'Member'
  | 'Demo User';

export const OWNER_WORKSPACE_ROLES = ['Platform Super Admin', 'Organization Owner'] as const;
export const STAFF_WORKSPACE_ROLES = [...OWNER_WORKSPACE_ROLES, 'Trainer'] as const;

export function workspaceMembershipRole(role?: string): 'Organization Owner' | 'Trainer' | undefined {
  const normalized = role?.trim().toLowerCase();
  if (normalized === 'trainer') return 'Trainer';
  if (normalized === 'organization owner' || normalized === 'gym owner' || normalized === 'owner') return 'Organization Owner';
}

export function getRole(req: Request): UserRole {
  const user = req.user;
  if (user?.email?.toLowerCase() === 'demo@sweatfix.com' || user?.app_metadata?.role === 'Demo User') {
    return 'Demo User';
  }
  if (user?.app_metadata?.role === 'Platform Super Admin') {
    return 'Platform Super Admin';
  }
  const tenantRole = req.organizationContext?.roleKey;
  return tenantRole && tenantRole !== 'Platform Super Admin' ? tenantRole : 'Member';
}

export const requireRoles = (allowedRoles: readonly UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user?.id) {
      return next(new AuthError('Authentication required'));
    }

    const role = getRole(req);
    if (!allowedRoles.includes(role)) {
      return next(new ForbiddenError(`Access Denied: Role '${role}' is not authorized to perform this operation`));
    }

    next();
  };
};
