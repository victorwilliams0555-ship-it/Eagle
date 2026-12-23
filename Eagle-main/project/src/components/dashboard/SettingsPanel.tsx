import { useState, type FormEvent } from 'react';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { CARD_STYLE_OPTIONS } from '@/lib/bankOptions';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';
import { BankCardVisual } from '@/components/dashboard/BankCardVisual';
import type { CardStyle, Profile } from '@/types/bank';

interface SettingsForm {
  phone: string;
  occupation: string;
  nationality: string;
  address: string;
  city: string;
  state: string;
  cardStyle: CardStyle;
}

function initialForm(profile: Profile): SettingsForm {
  return {
    phone: profile.phone ?? '',
    occupation: profile.occupation,
    nationality: profile.nationality,
    address: profile.address,
    city: profile.city,
    state: profile.state,
    cardStyle: profile.card_style,
  };
}

export function SettingsPanel({ profile }: { profile: Profile }) {
  const { refreshProfile } = useAuth();
  const [form, setForm] = useState<SettingsForm>(() => initialForm(profile));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const update = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setSuccess(null);
  };

  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm(profile));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!form.address.trim() || !form.city.trim()) {
      setError('Address and city are required.');
      return;
    }
    if (form.phone.trim() && !/^\+?[0-9 ()-]{7,20}$/.test(form.phone.trim())) {
      setError('Enter a valid phone number.');
      return;
    }
    setSubmitting(true);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        phone: form.phone.trim() || null,
        occupation: form.occupation.trim(),
        nationality: form.nationality.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        card_style: form.cardStyle,
      })
      .eq('id', profile.id);
    setSubmitting(false);
    if (updateError) {
      setError('Your settings could not be saved. Please try again.');
      return;
    }
    setSuccess('Your settings have been saved.');
    await refreshProfile();
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <form onSubmit={handleSubmit} className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Settings</h2>
          <p className="mt-1 text-sm text-slate-600">Update your contact details and how your card looks. Name, date of birth and account type are managed by the bank.</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Phone number">
            <input className={inputClass} value={form.phone} onChange={(event) => update('phone', event.target.value)} placeholder="+1 555 000 0000" />
          </Field>
          <Field label="Occupation">
            <input className={inputClass} value={form.occupation} onChange={(event) => update('occupation', event.target.value)} />
          </Field>
          <Field label="Nationality">
            <input className={inputClass} value={form.nationality} onChange={(event) => update('nationality', event.target.value)} />
          </Field>
          <Field label="State or region">
            <input className={inputClass} value={form.state} onChange={(event) => update('state', event.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Street address">
              <input className={inputClass} value={form.address} onChange={(event) => update('address', event.target.value)} />
            </Field>
          </div>
          <Field label="City">
            <input className={inputClass} value={form.city} onChange={(event) => update('city', event.target.value)} />
          </Field>
        </div>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-slate-900">Card design</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {CARD_STYLE_OPTIONS.map((option) => {
              const selected = form.cardStyle === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => update('cardStyle', option.value)}
                  className={`group rounded-2xl border p-3 text-left transition duration-200 hover:-translate-y-0.5 ${selected ? 'border-emerald-500 ring-4 ring-emerald-500/15' : 'border-slate-200 hover:border-slate-300'}`}
                >
                  <span className={`block h-14 rounded-xl shadow-md ${option.surface}`} aria-hidden />
                  <span className="mt-3 block text-sm font-semibold text-slate-900">{option.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {error && <Notice tone="error">{error}</Notice>}
        {success && <Notice tone="success">{success}</Notice>}

        <button type="submit" disabled={submitting || !dirty} className={`${buttonVariants.primary} w-full sm:w-auto`}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
          {submitting ? 'Saving...' : 'Save changes'}
        </button>
      </form>

      <aside className="space-y-6 rounded-3xl bg-slate-900 p-6 text-slate-200 sm:p-8">
        <div>
          <p className="text-sm text-slate-400">Card preview</p>
          <p className="mt-1 text-xs text-slate-500">Move your cursor over the card to see it tilt.</p>
        </div>
        <BankCardVisual holder={profile.full_name} accountNumber={profile.account_number} style={form.cardStyle} />
      </aside>
    </div>
  );
}
