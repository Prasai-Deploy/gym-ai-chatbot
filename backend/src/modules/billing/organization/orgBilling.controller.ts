import { Request, Response, NextFunction } from 'express';
import { createOrgBillingReadService, OrgBillingService, orgBillingService } from './orgBilling.service';
import {
  CancelOrgSubscriptionDTO,
  UpdateOrgBillingAccountDTO,
  InvoiceQuerySchema,
} from './orgBilling.schemas';
import { AuthError, ForbiddenError } from '@errors/AppError';

export class OrgBillingController {
  constructor(private readonly service: OrgBillingService = orgBillingService) {}

  private getReadService(req: Request): OrgBillingService {
    if (!req.authToken) throw new AuthError('Authentication required');
    return createOrgBillingReadService(req.authToken);
  }

  private getOrgId(req: Request): string {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) {
      throw new ForbiddenError('Tenant organization context not resolved or unauthorized.');
    }
    return orgId;
  }

  public getBillingStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const data = await this.getReadService(req).getBillingStatus(orgId);
      return res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  public getPlans = async (req: Request, res: Response, next: NextFunction) => {
    try {
      this.getOrgId(req);
      const plans = await this.getReadService(req).getPlans();
      return res.status(200).json({ success: true, data: plans });
    } catch (err) {
      next(err);
    }
  };

  public getBillingAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const account = await this.getReadService(req).getBillingAccount(orgId);
      return res.status(200).json({ success: true, data: account });
    } catch (err) {
      next(err);
    }
  };

  public updateBillingAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const validated = UpdateOrgBillingAccountDTO.parse(req.body);
      const account = await this.service.updateBillingAccount(orgId, validated);
      return res.status(200).json({ success: true, data: account });
    } catch (err) {
      next(err);
    }
  };

  public createCheckout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const session = await this.service.createCheckoutIntent(orgId);
      return res.status(200).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  };

  public verifyPayment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const result = await this.service.verifyPayment(orgId);
      return res.status(200).json({
        success: true,
        data: result,
        message: 'Payment verified and organization subscription activated successfully.',
      });
    } catch (err) {
      next(err);
    }
  };

  public cancelSubscription = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const validated = CancelOrgSubscriptionDTO.parse(req.body);
      const sub = await this.service.cancelSubscription(
        orgId,
        validated.cancel_at_period_end,
        validated.reason
      );
      return res.status(200).json({
        success: true,
        data: sub,
        message: 'Organization subscription cancellation scheduled.',
      });
    } catch (err) {
      next(err);
    }
  };

  public getInvoices = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const query = InvoiceQuerySchema.parse(req.query);
      const result = await this.getReadService(req).getInvoices(orgId, query);
      return res.status(200).json({
        success: true,
        data: result.invoices,
        meta: {
          total: result.total,
          limit: query.limit,
          offset: query.offset,
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public getInvoiceById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const invoice = await this.getReadService(req).getInvoiceById(orgId, req.params.invoiceId);
      return res.status(200).json({ success: true, data: invoice });
    } catch (err) {
      next(err);
    }
  };

  public getFinancialSummary = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = this.getOrgId(req);
      const from = req.query.from as string | undefined;
      const to = req.query.to as string | undefined;
      const summary = await this.getReadService(req).getFinancialSummary(orgId, from, to);
      return res.status(200).json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  };

  public handleWebhook = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.service.handleWebhook();
      return res.status(200).json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  };
}

export const orgBillingController = new OrgBillingController();
