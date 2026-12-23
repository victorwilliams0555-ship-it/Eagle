import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Banknote, CreditCard, HandCoins, Receipt, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { ACCOUNT_TYPES } from '@/lib/bankOptions';
import { CREDIT_KINDS, KIND_LABELS } from '@/lib/transactionKinds';
import { formatDateTime, formatMoney } from '@/lib/locale';
import { navigate } from '@/lib/navigation';
import { BankCardVisual } from '@/components/dashboard/BankCardVisual';
import { formatAccountNumber } from '@/lib/accountNumber';
import { TransactionReceipt } from '@/components/receipts/TransactionReceipt';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';
import type { Profile, Transaction } from '@/types/bank';

export function AccountOverview({ profile }: { profile: Profile }) {
  const accountLabel = ACCOUNT_TYPES.find((type) => type.value === profile.account_type)?.label ?? 'Account';
  const [receiptFor, setReceiptFor] = useState<Transaction | null>(null);
  const transactions = useAsyncData(async () => {
    const result = await supabase.from('transactions').select('*').order('created_at', { ascending: false }).limit(25);
    return (unwrap(result) ?? []) as Transaction[];
  }, [profile.id, profile.balance]);

  const actions = [
    { label: 'Send money', icon: Send, tab: 'transfer' },
    { label: 'Withdraw', icon: Banknote, tab: 'withdraw' },
    { label: 'Order a card', icon: CreditCard, tab: 'cards' },
    { label: 'Apply for a loan', icon: HandCoins, tab: 'loans' },
  ];

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-900 p-7 text-white shadow-2xl shadow-slate-900/20 sm:p-9">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl" aria-hidden />
        <div className="relative space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-300">{accountLabel}</p>
              <p className="text-4xl font-bold tracking-tight sm:text-5xl">{formatMoney(profile.balance, profile.currency)}</p>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest text-emerald-300">{profile.currency}</span>
          </div>
          <div className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
            <div>
              <p className="text-slate-400">Account number</p>
              <p className="font-mono text-base font-semibold tracking-wider">{formatAccountNumber(profile.account_number)}</p>
            </div>
            <div>
              <p className="text-slate-400">Account holder</p>
              <p className="font-semibold">{profile.full_name}</p>
            </div>
          </div>
        </div>
      </section>
        <BankCardVisual holder={profile.full_name} accountNumber={profile.account_number} style={profile.card_style} className="self-center" />
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {actions.map((action) => (
          <button
            key={action.tab}
            type="button"
            onClick={() => navigate(`/dashboard?tab=${action.tab}`)}
            className="group flex flex-col items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 transition group-hover:bg-emerald-500 group-hover:text-slate-950">
              <action.icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="font-semibold text-slate-900">{action.label}</span>
          </button>
        ))}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Recent activity</h2>
          <button type="button" onClick={() => navigate('/dashboard?tab=alerts')} className="text-sm font-semibold text-emerald-700 hover:text-emerald-600">
            View alerts
          </button>
        </div>

        {transactions.loading ? (
          <Spinner label="Loading activity" />
        ) : transactions.error ? (
          <div className="space-y-4">
            <Notice tone="error">We could not load your activity: {transactions.error}</Notice>
            <button type="button" onClick={transactions.reload} className={buttonVariants.outline}>Try again</button>
          </div>
        ) : transactions.data && transactions.data.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {transactions.data.map((item) => {
              const credit = CREDIT_KINDS.includes(item.kind);
              return (
                <li key={item.id} className="flex items-center justify-between gap-4 py-4">
                  <div className="flex min-w-0 items-center gap-4">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${credit ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}`}>
                      {credit ? <ArrowDownLeft className="h-4 w-4" aria-hidden /> : <ArrowUpRight className="h-4 w-4" aria-hidden />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{item.description}</p>
                      <p className="text-xs text-slate-500">
                        {KIND_LABELS[item.kind]} - {formatDateTime(item.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <p className={`font-semibold ${credit ? 'text-emerald-700' : 'text-slate-900'}`}>
                        {credit ? '+' : '-'}
                        {formatMoney(item.amount, item.currency)}
                      </p>
                      <p className="text-xs text-slate-500">Bal. {formatMoney(item.balance_after, item.currency)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptFor(item)}
                      aria-label={`Open receipt for ${item.description}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Receipt className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-10 text-center text-sm text-slate-500">No transactions yet. Your activity will appear here.</p>
        )}
      </section>

      {receiptFor && (
        <TransactionReceipt
          transaction={receiptFor}
          account={{ holder: profile.full_name, accountNumber: profile.account_number, currency: profile.currency }}
          onClose={() => setReceiptFor(null)}
        />
      )}
    </div>
  );
}
