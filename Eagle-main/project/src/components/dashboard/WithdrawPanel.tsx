import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useFxRates } from '@/lib/marketData';
import { refreshMarketRates } from '@/lib/marketRates';
import { formatMoney, listCountries, listCurrencies } from '@/lib/locale';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';
import { WITHDRAWAL_METHOD_OPTIONS } from '@/lib/bankOptions';

const INTERNATIONAL_METHOD = 'international';

export function WithdrawPanel() {
  const { profile, refreshProfile } = useAuth();
  const { rates, state: fxState } = useFxRates();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState(WITHDRAWAL_METHOD_OPTIONS[0].value);
  const [country, setCountry] = useState('');
  const [payoutCurrency, setPayoutCurrency] = useState('USD');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!profile) return null;

  const isInternational = method === INTERNATIONAL_METHOD;
  const value = Number(amount);
  const senderRate = rates[profile.currency];
  const payoutRate = rates[payoutCurrency];
  const payoutPreview =
    isInternational && senderRate && payoutRate && Number.isFinite(value) && value > 0 ? (value / senderRate) * payoutRate : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (isInternational && !country) {
      setError('Choose the country the money should be sent to.');
      return;
    }
    setSubmitting(true);
    try {
      await refreshMarketRates();
      const { error: rpcError } = await supabase.rpc('create_withdrawal', {
        p_amount: value,
        p_method: method,
        p_country: isInternational ? country : null,
        p_payout_currency: isInternational ? payoutCurrency : null,
      });
      if (rpcError) throw new Error(rpcError.message);
      setAmount('');
      setSuccess(
        isInternational
          ? `International wire of ${formatMoney(value, profile.currency)} to ${country} sent.`
          : `Withdrawal of ${formatMoney(value, profile.currency)} processed.`,
      );
      await refreshProfile();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Withdraw funds</h2>
          <p className="mt-1 text-sm text-slate-600">Withdrawals are deducted from your balance immediately.</p>
        </div>

        <Field label={`Amount (${profile.currency})`}>
          <input type="number" min="0" step="0.01" className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" />
        </Field>

        <Field label="Withdrawal method">
          <select className={inputClass} value={method} onChange={(event) => setMethod(event.target.value)}>
            {WITHDRAWAL_METHOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        {isInternational && (
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Destination country">
              <select className={inputClass} value={country} onChange={(event) => setCountry(event.target.value)}>
                <option value="">Choose a country</option>
                {listCountries().map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Paid out in">
              <select className={inputClass} value={payoutCurrency} onChange={(event) => setPayoutCurrency(event.target.value)}>
                {listCurrencies().map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.name} ({currency.code})
                  </option>
                ))}
              </select>
            </Field>
            <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50 p-5" aria-live="polite">
              <p className="text-sm text-slate-500">Recipient receives about</p>
              <p className="text-xl font-bold text-slate-900">
                {payoutPreview !== null ? formatMoney(payoutPreview, payoutCurrency) : '--'}
              </p>
              <p className="text-xs text-slate-500">
                Converted at the live rate{fxState === 'error' ? ' (rates unavailable)' : ''}. Your bank may apply a transfer fee.
              </p>
            </div>
          </div>
        )}

        {error && <Notice tone="error">{error}</Notice>}
        {success && <Notice tone="success">{success}</Notice>}

        <button type="submit" disabled={submitting} className={`${buttonVariants.primary} w-full sm:w-auto`}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {submitting ? 'Processing...' : 'Withdraw'}
          {!submitting && <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
      </form>

      <aside className="rounded-3xl bg-slate-900 p-6 text-slate-200 sm:p-8">
        <p className="text-sm text-slate-400">Available balance</p>
        <p className="mt-2 text-3xl font-bold text-white">{formatMoney(profile.balance, profile.currency)}</p>
        <p className="mt-6 text-sm leading-relaxed text-slate-400">
          Withdrawals cannot exceed your available balance. Each one also creates an alert in your Alerts tab with your new balance.
        </p>
      </aside>
    </div>
  );
}
