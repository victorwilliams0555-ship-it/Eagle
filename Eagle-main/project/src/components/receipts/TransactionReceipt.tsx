import { Printer } from 'lucide-react';
import { formatAccountNumber } from '@/lib/accountNumber';
import { CREDIT_KINDS, KIND_LABELS } from '@/lib/transactionKinds';
import { formatMoney } from '@/lib/locale';
import { Modal, buttonVariants } from '@/components/ui/primitives';
import type { Transaction } from '@/types/bank';

export interface ReceiptAccount {
  holder: string;
  accountNumber: string | null;
  currency: string;
}

const PRINT_STYLES = `
@media print {
  body * { visibility: hidden; }
  #transaction-receipt, #transaction-receipt * { visibility: visible; }
  #transaction-receipt { position: absolute; left: 0; top: 0; width: 100%; border: none; box-shadow: none; }
}`;

export function TransactionReceipt({
  transaction,
  account,
  onClose,
}: {
  transaction: Transaction;
  account: ReceiptAccount;
  onClose: () => void;
}) {
  const credit = CREDIT_KINDS.includes(transaction.kind);
  const receiptNumber = transaction.id.slice(0, 8).toUpperCase();
  const issued = new Date(transaction.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  const counterparty = transaction.counterparty ? formatAccountNumber(transaction.counterparty) : null;

  const rows: { label: string; value: string }[] = [
    { label: 'Receipt number', value: receiptNumber },
    { label: 'Date and time', value: issued },
    { label: 'Transaction type', value: KIND_LABELS[transaction.kind] },
    { label: 'Account holder', value: account.holder },
    { label: 'Account number', value: formatAccountNumber(account.accountNumber) },
    { label: 'Reference', value: transaction.description },
    ...(counterparty ? [{ label: 'Other account', value: counterparty }] : []),
    { label: 'Balance after', value: formatMoney(transaction.balance_after, transaction.currency) },
  ];

  return (
    <Modal title="Transaction receipt" onClose={onClose}>
      <style>{PRINT_STYLES}</style>
      <div id="transaction-receipt" className="space-y-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-300 pb-6">
          <div>
            <p className="text-sm font-bold text-slate-900">Eagle Federal Credit Union</p>
            <p className="text-xs uppercase tracking-widest text-emerald-700">Transaction receipt</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${credit ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}
          >
            {credit ? 'Credit' : 'Debit'}
          </span>
        </div>

        <div className="text-center">
          <p className="text-sm text-slate-500">Amount</p>
          <p className={`mt-1 text-4xl font-bold tracking-tight ${credit ? 'text-emerald-700' : 'text-slate-900'}`}>
            {credit ? '+' : '-'}
            {formatMoney(transaction.amount, transaction.currency)}
          </p>
        </div>

        <dl className="divide-y divide-slate-100 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-6 py-3">
              <dt className="text-slate-500">{row.label}</dt>
              <dd className="text-right font-semibold text-slate-900 break-words">{row.value}</dd>
            </div>
          ))}
        </dl>

        <p className="border-t border-dashed border-slate-300 pt-6 text-center text-xs text-slate-500">
          This receipt is generated from Eagle Federal Credit Union account records.
        </p>
      </div>

      <div className="mt-6 flex justify-end">
        <button type="button" onClick={() => window.print()} className={buttonVariants.dark}>
          <Printer className="h-4 w-4" aria-hidden />
          Print receipt
        </button>
      </div>
    </Modal>
  );
}
