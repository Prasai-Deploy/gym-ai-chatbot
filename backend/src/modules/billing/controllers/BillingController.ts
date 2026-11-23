import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { BillingService } from '../services/BillingService';
import {
  CreateCheckoutDTO,
  VerifyRazorpayPaymentDTO,
} from '../domain/BillingSchemas';
import { createUserClient } from '@database/supabase';
import { SubscriptionRepository } from '../repositories/SubscriptionRepository';
import { getRole } from '@middleware/rbac.middleware';
import { AuthError, ValidationError } from '@errors/AppError';
import { isFreeMvp } from '../../../config/productMode';

declare global {
  namespace Express {
    interface Request {
      rawBillingBody?: Buffer;
    }
  }
}

const reviewPage = z.object({
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const reviewDecision = z.object({
  eventId: z.string().regex(/^razorpay:(test|live):acc_[a-zA-Z0-9]{8,40}:[a-zA-Z0-9_-]{8,128}$/),
  action: z.enum(['recheck', 'dismiss']),
  reason: z.string().trim().min(1).max(1000),
}).strict();

export class BillingController {
  constructor(private readonly service: BillingService) {}

  private readRepository(req: Request) {
    if (!req.authToken) throw new AuthError('Authentication required');
    return new SubscriptionRepository(createUserClient(req.authToken));
  }

  public getStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user?.id || !req.authToken) throw new AuthError('Authentication required');
      const userId = user.id;
      const freeMvp = isFreeMvp();

      const userContext = {
        id: userId,
        email: user.email,
        role: freeMvp ? undefined : getRole(req),
      };

      const repo = freeMvp ? undefined : this.readRepository(req);
      const result = await this.service.getSubscriptionStatus(userId, userContext, repo);
      if (result.isFailure()) throw result.error;

      return res.status(200).json({
        success: true,
        data: result.value,
      });
    } catch (err) {
      next(err);
    }
  };

  public createRazorpayCheckout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as any).user;
      const userId = user.id;
      const parsed = CreateCheckoutDTO.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError(parsed.error.errors[0].message);
      }

      const result = await this.service.createRazorpayCheckout(
        userId,
        parsed.data.tier,
        parsed.data.interval,
        { email: user.email, role: getRole(req) }
      );

      if (result.isFailure()) throw result.error;

      return res.status(200).json({
        success: true,
        data: result.value,
      });
    } catch (err) {
      next(err);
    }
  };

  public verifyRazorpayPayment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const parsed = VerifyRazorpayPaymentDTO.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError(parsed.error.errors[0].message);
      }

      const result = await this.service.verifyRazorpayPayment(userId, parsed.data);
      if (result.isFailure()) throw result.error;

      return res.status(200).json({
        success: true,
        data: result.value,
      });
    } catch (err) {
      next(err);
    }
  };

  public handleRazorpayWebhook = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const signature = (req.headers['x-razorpay-signature'] || '') as string;
      const rawBody = req.rawBillingBody;
      if (!rawBody || (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')) {
        throw new ValidationError('Missing uncompressed raw request body for webhook verification');
      }

      const result = await this.service.handleRazorpayWebhook(rawBody, signature, req.headers['x-razorpay-event-id']);
      if (result.isFailure()) throw result.error;

      return res.status(200).json({
        received: true,
        processed: result.value.processed,
        reason: result.value.reason,
      });
    } catch (err) {
      next(err);
    }
  };

  public cancelSubscription = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.service.cancelSubscription(userId, this.readRepository(req));
      if (result.isFailure()) throw result.error;

      return res.status(200).json({
        success: true,
        data: result.value,
      });
    } catch (err) {
      next(err);
    }
  };

  public getInvoices = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = (req as any).user.id;
      const result = await this.service.getInvoices(userId, this.readRepository(req));
      if (result.isFailure()) throw result.error;

      return res.status(200).json({
        success: true,
        data: result.value,
      });
    } catch (err) {
      next(err);
    }
  };

  public getAdminMetrics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.getAdminMetrics(this.readRepository(req));
      if (result.isFailure()) throw result.error;

      return res.status(200).json({
        success: true,
        data: result.value,
      });
    } catch (err) {
      next(err);
    }
  };

  public getReversalReviews = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = reviewPage.safeParse(req.query);
      if (!query.success) throw new ValidationError('Invalid reversal review pagination');
      const data = await this.service.listReversalReviews(query.data.offset, query.data.limit);
      return res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  public decideReversalReview = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user?.id) throw new AuthError('Authentication required');
      const body = reviewDecision.safeParse(req.body);
      if (!body.success) throw new ValidationError('Invalid reversal review decision');
      const { eventId, action, reason } = body.data;
      const outcome = await this.service.reviewReversal(eventId, {
        id: req.user.id, reason, dismiss: action === 'dismiss',
      });
      return res.status(200).json({ success: true, data: { outcome } });
    } catch (err) {
      next(err);
    }
  };
}
