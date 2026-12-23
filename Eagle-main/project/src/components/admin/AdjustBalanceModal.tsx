import { useState, type FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { useFxRates } from '@/lib/marketData';
import { refreshMarketRates } from '@/lib/marketRates';
import { formatMoney, listCurrencies } from '@/lib/locale';
import { Field, Modal, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';
import type { Profile } from '@/types/bank';

type Direction = 'credit' | 'debit';

const DATE_CHIPS = [
  { label: 'Today', daysAgo: 0 },
  { label: 'Yesterday', daysAgo: 1 },
  { label: '7 days ago', daysAgo: 7 },
  { label: '30 days ago', daysAgo: 30 },
];

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function daysAgoInputValue(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return toDateInputValue(date);
}

function describeAdjustError(message: string): string {
  if (message.includes('too low')) return 'The customer balance is too low for this debit.';
  if (message.includes('future')) return 'The transaction date cannot be in the future.';
  if (message.includes('before the account was opened')) return 'The transaction date cannot be before the account was opened.';
  if (message.includes('Converted amount')) return 'The amount is too small to convert into the account currency.';
  return 'The balance could not be updated. Please try again.';
}

export function AdjustBalanceModal({ customer, onClose, onDone }: { customer: Profile; onClose: () => void; onDone: (message: string) => void }) {
  const today = toDateInputValue(new Date());
  const currencies = listCurrencies();
  const { rates, state: fxState } = useFxRates();
  const [direction, setDirection] = useState<Direction>('credit');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(customer.currency);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const value = Number(amount);
  const isForeign = currency !== customer.currency;
  const currencyRate = rates[currency];
  const accountRate = rates[customer.currency];
  const convertedPreview =
    isForeign && currencyRate && accountRate && Number.isFinite(value) && value > 0 ? (value / currencyRate) * accountRate : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!date || date > today) {
      setError('Choose a date that is today or earlier.');
      return;
    }
    setSubmitting(true);
    try {
      await refreshMarketRates();
    } catch {
      setSubmitting(false);
      setError('Live exchange rates could not be refreshed. Please try again.');
      return;
    }
    const effectiveAt = date === today ? null : new Date(`${date}T12:00:00`).toISOString();
    const { error: rpcError } = await supabase.rpc('admin_adjust_balance', {
      p_user_id: customer.id,
      p_direction: direction,
      p_amount: value,
      p_note: note.trim(),
      p_currency: currency,
      p_effective_at: effectiveAt,
    });
    setSubmitting(false);
    if (rpcError) {
      setError(describeAdjustError(rpcError.message));
      return;
    }
    onDone(
      `${direction === 'credit' ? 'Credited' : 'Debited'} ${formatMoney(value, currency)} ${direction === 'credit' ? 'to' : 'from'} ${customer.full_name}. The customer has been notified.`,
    );
  };

  return (
    <Modal title={`Credit or debit: ${customer.full_name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <p className="text-sm text-slate-600">
          Current balance: <span className="font-semibold text-slate-900">{formatMoney(customer.balance, customer.currency)}</span>
        </p>

        <div className="grid grid-cols-2 gap-3">
          {(['credit', 'debit'] as Direction[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={direction === option}
              onClick={() => setDirection(option)}
              className={`rounded-2xl border px-4 py-3 text-sm font-semibold capitalize transition ${
                direction === option
                  ? option === 'credit'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-rose-500 bg-rose-50 text-rose-800'
                  : 'border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="grid gap-5 sm:grid-cols-[1fr_1.2fr]">
          <Field label="Amount">
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              className={inputClass}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
            />
          </Field>
          <Field label="Currency">
            <select className={inputClass} value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {currencies.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.code} - {option.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {isForeign && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm" aria-live="polite">
            <p className="text-slate-500">Posted to the account in {customer.currency}</p>
            <p className="text-lg font-bold text-slate-900">
              {convertedPreview !== null ? formatMoney(convertedPreview, customer.currency) : '--'}
            </p>
            <p className="text-xs text-slate-500">
              Converted at the live rate{fxState === 'error' ? ' (rates unavailable)' : ''}. The final amount is set when you post.
            </p>
          </div>
        )}

        <Field label="Transaction date" hint="Choose any past date. Future dates are not allowed.">
          <div className="space-y-3">
            <input
              type="date"
              max={today}
              className={inputClass}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              {DATE_CHIPS.map((chip) => {
                const chipValue = daysAgoInputValue(chip.daysAgo);
                const active = date === chipValue;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setDate(chipValue)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Field>

        <Field label="Note shown to the customer" hint="Optional. Defaults to 'Bank adjustment'.">
          <input className={inputClass} maxLength={140} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>

        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" disabled={submitting} className={`${buttonVariants.dark} w-full`}>
          {submitting ? 'Posting...' : `Post ${direction}`}
        </button>
      </form>
    </Modal>
  );
}
