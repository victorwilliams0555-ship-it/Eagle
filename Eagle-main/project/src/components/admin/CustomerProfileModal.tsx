import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Receipt } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { ACCOUNT_TYPES, GENDER_OPTIONS } from '@/lib/bankOptions';
import { CREDIT_KINDS, KIND_LABELS } from '@/lib/transactionKinds';
import { formatDate, formatDateTime, formatMoney } from '@/lib/locale';
import { formatAccountNumber } from '@/lib/accountNumber';
import { TransactionReceipt } from '@/components/receipts/TransactionReceipt';
import { Modal, Notice, Spinner, StatusPill, buttonVariants } from '@/components/ui/primitives';
import type { Profile, Transaction } from '@/types/bank';

function labelFor(options: { value: string; label: string }[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export function CustomerProfileModal({ customer, onClose }: { customer: Profile; onClose: () => void }) {
  const [receiptFor, setReceiptFor] = useState<Transaction | null>(null);
  const transactions = useAsyncData(async () => {
    const result = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', customer.id)
      .order('created_at', { ascending: false })
      .limit(50);
    return (unwrap(result) ?? []) as Transaction[];
  }, [customer.id]);

  const details: { label: string; value: string }[] = [
    { label: 'Full name', value: customer.full_name },
    { label: 'Email', value: customer.email },
    { label: 'Phone', value: customer.phone ?? 'Not provided' },
    { label: 'Date of birth', value: formatDate(customer.date_of_birth) },
    { label: 'Gender', value: labelFor(GENDER_OPTIONS, customer.gender) },
    { label: 'Occupation', value: customer.occupation },
    { label: 'Nationality', value: customer.nationality },
    { label: 'Address', value: [customer.address, customer.city, customer.state].filter(Boolean).join(', ') },
    { label: 'Account type', value: labelFor(ACCOUNT_TYPES, customer.account_type) },
    { label: 'Account number', value: formatAccountNumber(customer.account_number) },
    { label: 'Currency', value: customer.currency },
    { label: 'Balance', value: formatMoney(customer.balance, customer.currency) },
    { label: 'Identity document', value: customer.id_document_path ? 'On file' : 'Not uploaded' },
    { label: 'Applied', value: formatDate(customer.created_at) },
    { label: 'Approved', value: customer.approved_at ? formatDate(customer.approved_at) : 'Not yet approved' },
  ];

  return (
    <Modal title={`${customer.full_name}'s profile`} onClose={onClose}>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={customer.status} />
          {customer.status_reason && <span className="text-sm text-slate-600">Reason: {customer.status_reason}</span>}
        </div>

        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {details.map((item) => (
            <div key={item.label} className="border-b border-slate-100 pb-3">
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{item.label}</dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-900">{item.value}</dd>
            </div>
          ))}
        </dl>

        <section className="space-y-4">
          <h3 className="text-base font-bold text-slate-900">Transactions</h3>
          {transactions.loading ? (
            <Spinner label="Loading transactions" />
          ) : transactions.error ? (
            <div className="space-y-4">
              <Notice tone="error">We could not load transactions: {transactions.error}</Notice>
              <button type="button" onClick={transactions.reload} className={buttonVariants.outline}>
                Try again
              </button>
            </div>
          ) : transactions.data && transactions.data.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
              {transactions.data.map((item) => {
                const credit = CREDIT_KINDS.includes(item.kind);
                return (
                  <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${credit ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}`}>
                        {credit ? <ArrowDownLeft className="h-4 w-4" aria-hidden /> : <ArrowUpRight className="h-4 w-4" aria-hidden />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{item.description}</p>
                        <p className="text-xs text-slate-500">
                          {KIND_LABELS[item.kind]} - {formatDateTime(item.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <p className={`text-sm font-semibold ${credit ? 'text-emerald-700' : 'text-slate-900'}`}>
                        {credit ? '+' : '-'}
                        {formatMoney(item.amount, item.currency)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setReceiptFor(item)}
                        aria-label={`Generate receipt for ${item.description}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Receipt className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
              This customer has no transactions yet.
            </p>
          )}
        </section>
      </div>

      {receiptFor && (
        <TransactionReceipt
          transaction={receiptFor}
          account={{ holder: customer.full_name, accountNumber: customer.account_number, currency: customer.currency }}
          onClose={() => setReceiptFor(null)}
        />
      )}
    </Modal>
  );
}
