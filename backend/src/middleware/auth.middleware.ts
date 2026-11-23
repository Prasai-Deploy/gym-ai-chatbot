import { Request, Response, NextFunction } from 'express';
import type { User } from '@supabase/supabase-js';
import { AuthError } from '@errors/AppError';
import { supabase } from '@database/supabase';
import { requireRoles, UserRole } from './rbac.middleware';

declare global {
  namespace Express {
    interface Request {
      user: User;
      authToken?: string;
    }
  }
}

export const ALLOWED_ADMIN_ROLES: UserRole[] = [
  'Platform Super Admin',
  'Organization Owner',
  'Gym Manager',
];

/** Verify the bearer token with Supabase Auth before exposing identity to downstream code. */
export const requireAuth = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const header = req.headers.authorization;
    if (!header) throw new AuthError('Missing Authorization header');
    const token = /^Bearer ([^\s,]+)$/i.exec(header)?.[1];
    if (!token) {
      throw new AuthError('Invalid Authorization header');
    }

    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user?.id) {
      throw new AuthError('Invalid or expired token');
    }

    req.user = user;
    req.authToken = token;
    next();
  } catch (error) {
    next(error);
  }
};

const authorizeAdmin = requireRoles(ALLOWED_ADMIN_ROLES);

export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (req.user) return authorizeAdmin(req, res, next);

  return requireAuth(req, res, (error?: unknown) => {
    if (error) return next(error);
    authorizeAdmin(req, res, next);
  });
};
