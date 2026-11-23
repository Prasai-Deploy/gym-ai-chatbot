import { z } from 'zod';
import { httpClient } from './httpClient';

const timestamp = z.string().refine((value) => Number.isFinite(Date.parse(value)));
const invoiceHistory = z.array(z.object({
  id: z.string().min(1),
  amount_paid: z.number().finite().nonnegative(),
  currency: z.string().regex(/^[a-zA-Z]{3}$/).transform((value) => value.toUpperCase()),
  status: z.string().min(1),
  paid_at: timestamp.nullish(),
  created_at: timestamp,
}));

export type PastPayment = z.infer<typeof invoiceHistory>[number];

/** Historical reads only; no subscription status, checkout or provider operations. */
export const paymentHistoryApi = {
  async getInvoices(): Promise<PastPayment[]> {
    const response: any = await httpClient.get('/billing/invoices');
    const parsed = invoiceHistory.safeParse(response?.data);
    if (response?.success !== true || !parsed.success) {
      throw new Error('Past payments could not be read. Please retry.');
    }
    return parsed.data;
  },
};
