import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

const checkout = vi.hoisted(() => ({ load: vi.fn(), create: vi.fn(), verify: vi.fn() }));
vi.mock('../features/owner/services/razorpayCheckout', () => ({ loadOrganizationCheckout: checkout.load }));
vi.mock('../features/owner/hooks/useOwnerOverview', () => ({ useOwnerOverview: () => ({ data: { locations: [] } }) }));
vi.mock('../features/owner/hooks/useOwnerBilling', () => ({
  useOrgBillingStatus: () => ({ data: { availablePlans: [{ id: 'plan', plan_code: 'gym_starter',
    name: 'Starter', is_configured: true, amount_paise: 499900, interval: 'monthly', max_locations: 1, max_staff: 5, max_members: 100 }] } }),
  useOrgInvoices: () => ({ data: { invoices: [] } }),
  useOrgFinancials: () => ({}),
  useCreateOrgCheckout: () => ({ mutateAsync: checkout.create }),
  useVerifyOrgPayment: () => ({ mutateAsync: checkout.verify }),
}));
vi.mock('../features/owner/components/OwnerHeader', () => ({ OwnerHeader: () => null }));
vi.mock('../features/owner/components/OwnerNav', () => ({ OwnerNav: () => null }));
vi.mock('../features/owner/components/billing/OrgSubscriptionCard', () => ({ OrgSubscriptionCard: () => null }));
vi.mock('../features/owner/components/billing/OrgInvoiceTable', () => ({ OrgInvoiceTable: () => <div>Invoice ledger</div> }));
import { OwnerBillingPage } from '../features/owner/pages/OwnerBillingPage';

it('keeps billing reads visible and disables checkout before loading the provider', () => {
  const html = renderToStaticMarkup(<OwnerBillingPage />);
  expect(html).toContain('Organization checkout is temporarily unavailable.');
  expect(html).toContain('Invoice ledger');
  expect(html).toMatch(/<button[^>]+id="select-plan-gym_starter"[^>]+disabled[^>]*><span>Checkout Unavailable/);
  expect(checkout.load).not.toHaveBeenCalled();
  expect(checkout.create).not.toHaveBeenCalled();
  expect(checkout.verify).not.toHaveBeenCalled();
});
