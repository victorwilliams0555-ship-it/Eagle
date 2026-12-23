import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { useFxRates } from '@/lib/marketData';
import { refreshMarketRates } from '@/lib/marketRates';
import { formatAccountNumber } from '@/lib/accountNumber';
import { TransferCodesGate, type CodeSection } from '@/components/dashboard/TransferCodesGate';
import { formatMoney } from '@/lib/locale';
import { Field, Notice, Spinner, buttonVariants, inputClass } from '@/components/ui/primitives';

const CODE_SECTION_COUNT = 4;

interface RecipientInfo {
  full_name: string;
  currency: string;
}

function parseRecipient(value: unknown): RecipientInfo | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.full_name !== 'string' || typeof record.currency !== 'string') return null;
  return { full_name: record.full_name, currency: record.currency };
}

export function TransferPanel() {
  const { profile } = useAuth();
  const codes = useAsyncData(async () => {
    const result = await supabase.rpc('get_my_custom_codes');
    return (unwrap(result) ?? []) as CodeSection[];
  }, [profile?.id]);

  if (!profile) return null;
  if (codes.loading) return <Spinner label="Checking transfer codes" />;
  if (codes.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not check your transfer codes: {codes.error}</Notice>
        <button type="button" onClick={codes.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const sections = codes.data ?? [];
  if (sections.length < CODE_SECTION_COUNT) {
    return (
      <Notice tone="info">
        Your transfer codes have not been set up yet. Please contact the bank to activate transfers on your account.
      </Notice>
    );
  }
  const verified = sections.filter((section) => section.verified_at !== null).length;
  if (verified < CODE_SECTION_COUNT) {
    return <TransferCodesGate sections={sections} onVerified={codes.reload} />;
  }

  return <TransferForm />;
}

function TransferForm() {
  const { profile, refreshProfile } = useAuth();
  const { rates, state: fxState } = useFxRates();
  const [recipient, setRecipient] = useState('');
  const [recipientInfo, setRecipientInfo] = useState<RecipientInfo | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const accountNumber = recipient.replace(/\s/g, '');
  const isFullNumber = /^\d{14}$/.test(accountNumber);

  useEffect(() => {
    if (!isFullNumber) {
      setRecipientInfo(null);
      setLookupError(null);
      setLooking(false);
      return;
    }
    let cancelled = false;
    setLooking(true);
    setLookupError(null);
    supabase.rpc('lookup_transfer_recipient', { p_to_account: accountNumber }).then(({ data, error: rpcError }) => {
      if (cancelled) return;
      setLooking(false);
      const parsed = rpcError ? null : parseRecipient(data);
      if (!parsed) {
        setRecipientInfo(null);
        setLookupError(rpcError?.message ?? 'We could not find that account.');
        return;
      }
      setRecipientInfo(parsed);
    });
    return () => {
      cancelled = true;
    };
  }, [accountNumber, isFullNumber]);

  if (!profile) return null;

  const amountValue = Number(amount);
  const crossCurrency = recipientInfo !== null && recipientInfo.currency !== profile.currency;
  const senderRate = rates[profile.currency];
  const recipientRate = recipientInfo ? rates[recipientInfo.currency] : undefined;
  const receivePreview =
    crossCurrency && senderRate && recipientRate && Number.isFinite(amountValue) && amountValue > 0
      ? (amountValue / senderRate) * recipientRate
      : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!isFullNumber) {
      setError('Enter the 14-digit account number of the recipient.');
      return;
    }
    if (!recipientInfo) {
      setError(lookupError ?? 'We could not confirm the recipient account.');
      return;
    }
    if (!Number.isFinite(amountValue) || amountValue <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    setSubmitting(true);
    try {
      await refreshMarketRates();
      const { error: rpcError } = await supabase.rpc('create_transfer', {
        p_to_account: accountNumber,
        p_amount: amountValue,
        p_description: description.trim() || 'Transfer',
      });
      if (rpcError) throw new Error(rpcError.message);
      setSuccess(`Sent ${formatMoney(amountValue, profile.currency)} to ${recipientInfo.full_name} (${formatAccountNumber(accountNumber)}).`);
      setRecipient('');
      setAmount('');
      setDescription('');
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
          <h2 className="text-xl font-bold text-slate-900">Send money</h2>
          <p className="mt-1 text-sm text-slate-600">Send to any active Eagle FCU account, in any currency. Amounts convert at the live rate.</p>
        </div>

        <Field label="Recipient account number" hint="14 digits.">
          <input inputMode="numeric" className={inputClass} value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="0000 0000 0000 00" />
        </Field>

        {looking && <Spinner label="Checking recipient" />}
        {recipientInfo && (
          <Notice tone="success">
            Recipient: {recipientInfo.full_name}, account in {recipientInfo.currency}.
          </Notice>
        )}
        {isFullNumber && lookupError && !looking && <Notice tone="error">{lookupError}</Notice>}

        <Field label={`Amount (${profile.currency})`}>
          <input type="number" min="0" step="0.01" className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" />
        </Field>

        {crossCurrency && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5" aria-live="polite">
            <p className="text-sm text-slate-500">Recipient receives about</p>
            <p className="text-xl font-bold text-slate-900">
              {receivePreview !== null && recipientInfo ? formatMoney(receivePreview, recipientInfo.currency) : '--'}
            </p>
            <p className="text-xs text-slate-500">
              Converted from {profile.currency} at the live rate{fxState === 'error' ? ' (rates unavailable)' : ''}.
            </p>
          </div>
        )}

        <Field label="Reference" hint="Optional. Shown on both account statements.">
          <input className={inputClass} value={description} maxLength={140} onChange={(event) => setDescription(event.target.value)} placeholder="Rent, invoice, gift..." />
        </Field>

        {error && <Notice tone="error">{error}</Notice>}
        {success && <Notice tone="success">{success}</Notice>}

        <button type="submit" disabled={submitting || !recipientInfo} className={`${buttonVariants.primary} w-full sm:w-auto`}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {submitting ? 'Sending...' : 'Send money'}
          {!submitting && <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
      </form>

      <aside className="rounded-3xl bg-slate-900 p-6 text-slate-200 sm:p-8">
        <p className="text-sm text-slate-400">Available balance</p>
        <p className="mt-2 text-3xl font-bold text-white">{formatMoney(profile.balance, profile.currency)}</p>
        <p className="mt-6 text-sm leading-relaxed text-slate-400">
          Both you and the recipient receive an alert with the new balance. Transfers are blocked if the recipient account is not yet active.
        </p>
      </aside>
    </div>
  );
}
