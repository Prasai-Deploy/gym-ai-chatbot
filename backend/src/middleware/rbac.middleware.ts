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

export const requireRoles = (allowedRoles: UserRole[]) => {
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
