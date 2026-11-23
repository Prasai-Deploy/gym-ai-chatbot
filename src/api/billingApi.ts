/** Retained monetization compatibility; active consumer pages do not depend on this module. */
import { httpClient } from './httpClient';

export interface SubscriptionStatusResponse {
  subscription: {
    tier: 'free' | 'pro' | 'elite';
    interval: 'monthly' | 'yearly';
    status: string;
    trial_started_at?: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
  };
  limits: {
    ai_queries_daily: number;
    ai_plans_monthly: number;
    pt_assignment: boolean;
    history_days: number;
  };
}

export interface InvoiceItem {
  id: string;
  amount_paid: number;
  currency: string;
  status: string;
  invoice_pdf?: string;
  created_at: string;
}

export interface RazorpayCheckoutData {
  provider: 'razorpay';
  subscriptionId: string;
  checkoutId: string;
  keyId: string;
  amount: number;
  currency: string;
}

export const billingApi = {
  getStatus: async (): Promise<SubscriptionStatusResponse> => {
    const res = await httpClient.get<any>('/billing/status');
    return res.data;
  },

  createRazorpayCheckout: async (interval: 'monthly' | 'yearly' = 'monthly', tier: string = 'pro'): Promise<RazorpayCheckoutData> => {
    const res = await httpClient.post<any>('/billing/razorpay/checkout', { tier, interval });
    return res.data;
  },

  verifyRazorpayPayment: async (payload: {
    checkout_id: string;
    razorpay_payment_id: string;
    razorpay_subscription_id: string;
    razorpay_signature: string;
  }): Promise<{ verified: true }> => {
    const res = await httpClient.post<any>('/billing/razorpay/verify', payload);
    return res.data;
  },

  cancelSubscription: async (): Promise<any> => {
    const res = await httpClient.delete<any>('/billing/subscription');
    return res.data;
  },

  getInvoices: async (): Promise<InvoiceItem[]> => {
    const res = await httpClient.get<any>('/billing/invoices');
    return res.data;
  },

  getAdminMetrics: async (): Promise<any> => {
    const res = await httpClient.get<any>('/billing/admin/metrics');
    return res.data;
  }
};
