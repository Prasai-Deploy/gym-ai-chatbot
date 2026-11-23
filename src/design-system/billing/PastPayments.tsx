import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { paymentHistoryApi } from '../../api/paymentHistoryApi';
import { Button } from '../components/Button';

export function PastPayments() {
  const { user } = useAuth();
  const payments = useQuery({
    queryKey: ['past-payments', user?.id],
    queryFn: paymentHistoryApi.getInvoices,
    enabled: !!user,
    retry: 1,
  });

  if (!user) return <p role="alert" className="p-6">Sign in to view your past payments.</p>;

  return (
    <section className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 text-slate-200 sm:px-6 sm:py-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold text-white">Past Payments</h1>
        <p>Historical receipts. Your fitness access does not depend on payment history.</p>
        <p className="text-sm text-slate-400">These records do not confirm the current status of any recurring payment mandate.</p>
      </header>
      {payments.isLoading ? (
        <p role="status">Loading past payments...</p>
      ) : payments.isError ? (
        <div role="alert" className="space-y-3 rounded-xl border border-red-500/30 p-4">
          <p>{payments.error.message || 'Unable to load past payments.'}</p>
          <Button variant="outline" disabled={payments.isFetching} onClick={() => void payments.refetch()}>Retry</Button>
        </div>
      ) : payments.data?.length === 0 ? (
        <p className="rounded-xl border border-white/10 p-5">No past payments recorded.</p>
      ) : (
        <ul aria-label="Past payment receipts" className="space-y-3">
          {payments.data?.map((payment) => (
            <li key={payment.id} className="grid gap-3 rounded-xl border border-white/10 bg-[#11141D] p-5 sm:grid-cols-3">
              <span className="break-words text-lg font-semibold text-white">
                {new Intl.NumberFormat(undefined, { style: 'currency', currency: payment.currency }).format(payment.amount_paid)}
              </span>
              <time dateTime={payment.paid_at || payment.created_at} className="text-sm text-slate-300">
                {new Date(payment.paid_at || payment.created_at).toLocaleDateString()}
              </time>
              <span className="break-words text-sm capitalize sm:text-right">{payment.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
