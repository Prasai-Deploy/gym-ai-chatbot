import { Request, Response, NextFunction } from 'express';
import { AuthError, SubscriptionRequiredError } from '@errors/AppError';
import { createUserClient } from '@database/supabase';
import { getRole } from './rbac.middleware';
import { logger } from '@logger/index';
import {
  EntitlementService,
  EntitlementResult,
  getFreeMvpEntitlement,
  UserIdentityContext,
} from '../modules/billing/services/EntitlementService';
import { SubscriptionRepository } from '../modules/billing/repositories/SubscriptionRepository';

declare global {
  namespace Express {
    interface Request {
      entitlement?: EntitlementResult;
    }
  }
}

export interface EntitlementMiddlewareOptions {
  feature?: string;
}

/**
 * STRIVA V2 — Authoritative Server-Side Entitlement Middleware
 *
 * Enforces subscription access strictly derived from verified Supabase JWT (req.user.id).
 * Rejects client headers, query parameters, or request body identity overrides.
 * Returns HTTP 403 (SubscriptionRequiredError) for authenticated but unentitled members.
 */
export const requireActiveEntitlement = (
  options?: EntitlementMiddlewareOptions,
  service?: EntitlementService
) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user?.id?.trim() || !req.authToken) {
        throw new AuthError('Authentication required to evaluate entitlement');
      }

      const free = getFreeMvpEntitlement(user.id);
      if (free) {
        req.entitlement = free;
        return next();
      }

      const userContext: UserIdentityContext = {
        id: user.id,
        email: user.email,
        role: getRole(req),
      };

      const evaluator = service ?? new EntitlementService(new SubscriptionRepository(createUserClient(req.authToken)));
      const entitlement = await evaluator.getEntitlement(userContext);

      // Attach authoritative decision to Request for downstream handlers/tools
      req.entitlement = entitlement;

      if (!entitlement.hasAccess) {
        logger.warn(
          {
            userId: user.id,
            feature: options?.feature,
            state: entitlement.state,
            reason: entitlement.reason,
          },
          '[EntitlementMiddleware] Access denied: Subscription or trial inactive'
        );

        throw new SubscriptionRequiredError(
          'An active STRIVA subscription is required to access this feature.',
          entitlement.state
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export const requireEntitlement = requireActiveEntitlement;
