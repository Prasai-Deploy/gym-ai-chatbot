import { Request, Response, NextFunction } from 'express';
import { AuthError } from '@errors/AppError';
import { createUserClient, supabaseAdmin } from '@database/supabase';
import { SubscriptionRepository } from '../modules/billing/repositories/SubscriptionRepository';
import { SubscriptionTier, TIER_LIMITS } from '../modules/billing/domain/BillingSchemas';

import { EntitlementService } from '../modules/billing/services/EntitlementService';
import { getRole } from './rbac.middleware';
import { isFreeMvp, MVP_LIMITS } from '../config/productMode';

const usageRepository = new SubscriptionRepository(supabaseAdmin);

async function getEntitledTier(req: Request): Promise<SubscriptionTier> {
  if (!req.user?.id || !req.authToken) throw new AuthError('Unauthorized access');
  const repo = new SubscriptionRepository(createUserClient(req.authToken));
  const result = await new EntitlementService(repo).getEntitlement({
    id: req.user.id, email: req.user.email, role: getRole(req),
  });
  const tier = result.tier;
  return result.hasAccess && (tier === 'pro' || tier === 'elite') ? tier : 'free';
}

const TIER_WEIGHT: Record<SubscriptionTier, number> = {
  free: 1,
  pro: 2,
  elite: 3
};

export const requireSubscription = (minTier: SubscriptionTier) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userTier = await getEntitledTier(req);
      // Feature access only; authentication above and independent RBAC remain mandatory.
      if (isFreeMvp()) return next();
      if (TIER_WEIGHT[userTier] < TIER_WEIGHT[minTier]) {
        return res.status(403).json({
          success: false,
          error: {
            message: `Feature requires ${minTier.toUpperCase()} subscription tier or higher.`,
            code: 'TIER_UPGRADE_REQUIRED',
            currentTier: userTier,
            requiredTier: minTier
          }
        });
      }

      next();
    } catch (err) {
      next(err);
    }
  };
};

export const checkFeatureLimit = (featureKey: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tier = await getEntitledTier(req);
      const limits = isFreeMvp() ? MVP_LIMITS : TIER_LIMITS[tier] || TIER_LIMITS.free;
      const limit = featureKey === 'ai_queries' ? limits.ai_queries_daily : limits.ai_plans_monthly;

      const usageRes = await usageRepository.checkAndUpdateFeatureUsage(req.user.id, featureKey, limit);
      if (usageRes.isFailure()) throw usageRes.error;

      if (!usageRes.value.allowed) {
        return res.status(429).json({
          success: false,
          error: {
            message: isFreeMvp() ? 'Your AI usage limit has been reached. Please try again after the usage window resets.'
              : `You have reached your ${featureKey} limit for your current ${tier.toUpperCase()} tier. Please upgrade to unlock higher limits.`,
            code: 'FEATURE_LIMIT_EXCEEDED',
            tier,
            featureKey,
            limit
          }
        });
      }

      // Attach remaining count to request headers for client visibility
      res.setHeader('X-Feature-Limit-Remaining', usageRes.value.remaining.toString());
      next();
    } catch (err) {
      next(err);
    }
  };
};
