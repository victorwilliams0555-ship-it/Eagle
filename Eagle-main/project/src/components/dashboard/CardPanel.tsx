import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { useRoute } from '@/lib/navigation';
import { CARD_KIND_OPTIONS, CARD_NETWORK_OPTIONS, CARD_TIER_OPTIONS } from '@/lib/bankOptions';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';
import { ApplicationStatusList, type ApplicationItem } from '@/components/dashboard/ApplicationStatusList';
import type { CardApplication, CardKind, CardNetwork, CardTier, Profile } from '@/types/bank';

const TIER_VALUES = CARD_TIER_OPTIONS.map((option) => option.value);

export function CardPanel({ profile }: { profile: Profile }) {
  const { params } = useRoute();
  const requestedTier = params.get('tier');
  const [kind, setKind] = useState<CardKind>('credit');
  const [tier, setTier] = useState<CardTier>(
    TIER_VALUES.includes(requestedTier as CardTier) ? (requestedTier as CardTier) : 'classic',
  );
  const [network, setNetwork] = useState<CardNetwork>('visa');
  const [cardholder, setCardholder] = useState(profile.full_name);
  const [limit, setLimit] = useState('');
  const [income, setIncome] = useState('');
  const [address, setAddress] = useState(profile.address ? `${profile.address}, ${profile.city}, ${profile.state}` : '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const applications = useAsyncData(async () => {
    const result = await supabase.from('card_applications').select('*').order('created_at', { ascending: false });
    return (unwrap(result) ?? []) as CardApplication[];
  }, [profile.id]);

  const items: ApplicationItem[] | null = applications.data?.map((card) => ({
    id: card.id,
    title: `${card.card_tier.charAt(0).toUpperCase()}${card.card_tier.slice(1)} ${card.card_kind} card (${card.network})`,
    detail: card.card_kind === 'credit' ? `Requested limit ${card.requested_limit.toLocaleString('en-US')} ${profile.currency}` : `Linked to your ${profile.currency} account`,
    status: card.status,
    note: card.admin_note,
    createdAt: card.created_at,
  })) ?? null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const requestedLimit = kind === 'credit' ? Number(limit) : 0;
    const monthlyIncome = kind === 'credit' ? Number(income) : 0;
    if (!cardholder.trim()) return setError('Enter the name exactly as it should appear on the card.');
    if (!address.trim()) return setError('Enter the address the card should be delivered to.');
    if (kind === 'credit' && (!Number.isFinite(requestedLimit) || requestedLimit <= 0)) {
      return setError('Enter the credit limit you would like to request.');
    }
    if (kind === 'credit' && (!Number.isFinite(monthlyIncome) || monthlyIncome < 0 || income.trim() === '')) {
      return setError('Enter your monthly income so we can assess your application.');
    }

    setSubmitting(true);
    const { error: insertError } = await supabase.from('card_applications').insert({
      card_kind: kind,
      card_tier: tier,
      network,
      cardholder_name: cardholder.trim(),
      requested_limit: requestedLimit,
      monthly_income: monthlyIncome,
      delivery_address: address.trim(),
    });
    setSubmitting(false);
    if (insertError) {
      setError('We could not submit your card request. Please try again.');
      return;
    }
    setSuccess('Your card request has been submitted. You will be notified once it is reviewed.');
    setLimit('');
    setIncome('');
    applications.reload();
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Order a card online</h2>
          <p className="mt-1 text-sm text-slate-600">Choose the card that suits you. Cards are delivered to the address below after approval.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {CARD_KIND_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={kind === option.value}
              onClick={() => setKind(option.value)}
              className={`rounded-2xl border p-4 text-left text-sm font-semibold transition ${kind === option.value ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-4 ring-emerald-500/15' : 'border-slate-200 text-slate-700 hover:border-slate-300'}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          {CARD_TIER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={tier === option.value}
              onClick={() => setTier(option.value)}
              className={`rounded-2xl border p-4 text-left transition ${tier === option.value ? 'border-emerald-500 ring-4 ring-emerald-500/15' : 'border-slate-200 hover:border-slate-300'}`}
            >
              <span className="block font-bold text-slate-900">{option.label}</span>
              <span className="block text-xs text-slate-500">{option.limit}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Network">
            <select className={inputClass} value={network} onChange={(event) => setNetwork(event.target.value as CardNetwork)}>
              {CARD_NETWORK_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Name on card">
            <input className={inputClass} value={cardholder} onChange={(event) => setCardholder(event.target.value)} />
          </Field>
          {kind === 'credit' && (
            <>
              <Field label={`Requested credit limit (${profile.currency})`}>
                <input type="number" min="0" step="100" className={inputClass} value={limit} onChange={(event) => setLimit(event.target.value)} placeholder="5000" />
              </Field>
              <Field label={`Monthly income (${profile.currency})`} hint="Used to assess your application.">
                <input type="number" min="0" step="100" className={inputClass} value={income} onChange={(event) => setIncome(event.target.value)} placeholder="3000" />
              </Field>
            </>
          )}
          <div className="md:col-span-2">
            <Field label="Delivery address">
              <input className={inputClass} value={address} onChange={(event) => setAddress(event.target.value)} />
            </Field>
          </div>
        </div>

        {error && <Notice tone="error">{error}</Notice>}
        {success && <Notice tone="success">{success}</Notice>}

        <button type="submit" disabled={submitting} className={`${buttonVariants.primary} w-full sm:w-auto`}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {submitting ? 'Submitting...' : 'Submit card request'}
          {!submitting && <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
      </form>

      <ApplicationStatusList
        heading="Your card requests"
        items={items}
        loading={applications.loading}
        error={applications.error}
        onRetry={applications.reload}
      />
    </div>
  );
}
