import { beforeEach, describe, expect, it, vi } from 'vitest';
const transport = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../api/httpClient', () => ({ httpClient: transport }));
import { paymentHistoryApi } from '../api/paymentHistoryApi';
import { consumerErrorMessage } from '../utils/consumerErrors';
import { authReturnPath } from '../lib/authReturn';

beforeEach(() => { transport.get.mockReset(); });

describe('historical payments read boundary', () => {
  it('reads only historical invoices and preserves amount/currency/status', async () => {
    transport.get.mockResolvedValue({ success: true, data: [{
      id: 'historical-receipt', amount_paid: 799, currency: 'inr', status: 'paid',
      paid_at: null, created_at: '2026-11-01T10:00:00Z',
    }] });
    expect(await paymentHistoryApi.getInvoices()).toEqual([{ id: 'historical-receipt', amount_paid: 799,
      currency: 'INR', status: 'paid', paid_at: null, created_at: '2026-11-01T10:00:00Z' }]);
    expect(transport.get).toHaveBeenCalledExactlyOnceWith('/billing/invoices');
    expect(Object.keys(paymentHistoryApi)).toEqual(['getInvoices']);
  });
  it('accepts an actual empty history', async () => {
    transport.get.mockResolvedValue({ success: true, data: [] });
    expect(await paymentHistoryApi.getInvoices()).toEqual([]);
  });
  it.each([undefined, {}, { success: false, data: [] }, { success: true, data: null },
    { success: true, data: [{ id: 'invalid', amount_paid: -1, currency: 'javascript:', status: 'paid', created_at: 'invalid' }] },
  ])('rejects malformed responses rather than inventing empty history', async (response) => {
    transport.get.mockResolvedValue(response);
    await expect(paymentHistoryApi.getInvoices()).rejects.toThrow('Past payments could not be read');
  });
  it('propagates service and authorization failures', async () => {
    const failure = Object.assign(new Error('Forbidden'), { status: 403 });
    transport.get.mockRejectedValue(failure);
    await expect(paymentHistoryApi.getInvoices()).rejects.toBe(failure);
  });
});

describe('safe consumer continuation and errors', () => {
  it.each(['/pricing', '/pricing?interval=yearly', '/membership-required', 'https://example.test', '//example.test'])
    ('maps retired or untrusted destination %s to the dashboard', (path) => {
      expect(authReturnPath(path)).toBe('/v3/dashboard');
    });
  it.each(['/checkout/success', '/checkout/cancel?interval=monthly', '/v3/billing'])
    ('maps historical payment return %s to the profile', (path) => {
      expect(authReturnPath(path)).toBe('/v3/profile');
    });
  it('keeps redirects from retired bookmarks in the correct workspace', () => {
    expect(authReturnPath('/owner/billing')).toBe('/owner/dashboard');
    expect(authReturnPath('/past-payments')).toBe('/v3/profile');
    expect(authReturnPath('/v3/profile')).toBe('/v3/profile');
  });
  it('does not turn old subscription errors into a purchase prompt', () => {
    expect(consumerErrorMessage({ code: 'SUBSCRIPTION_REQUIRED', message: 'Start a subscription' }, 'failed'))
      .toBe('Access to this feature is unavailable. Please reload or sign in again.');
  });
  it('distinguishes authentication, authorization, quota and service failures', () => {
    expect(consumerErrorMessage({ status: 401 }, 'failed')).toContain('sign in');
    expect(consumerErrorMessage({ status: 403 }, 'failed')).toContain('permission');
    expect(consumerErrorMessage({ status: 429, message: 'Upgrade' }, 'failed')).toContain('allowance resets');
    expect(consumerErrorMessage(new Error('Meal could not be saved'), 'failed')).toBe('Meal could not be saved');
  });
});
