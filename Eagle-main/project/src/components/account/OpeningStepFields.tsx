import { useMemo } from 'react';
import { Check, FileUp } from 'lucide-react';
import { ACCOUNT_TYPES, GENDER_OPTIONS } from '@/lib/bankOptions';
import { listCountries, listCurrencies } from '@/lib/locale';
import { Field, inputClass } from '@/components/ui/primitives';
import { ID_MIME_EXTENSIONS, type OpeningErrors, type OpeningValues } from '@/lib/accountOpening';
import type { AccountType } from '@/types/bank';

interface StepProps {
  values: OpeningValues;
  errors: OpeningErrors;
  onChange: <K extends keyof OpeningValues>(key: K, value: OpeningValues[K]) => void;
}

export function AccountStep({ values, errors, onChange }: StepProps) {
  const currencies = useMemo(() => listCurrencies(), []);

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        {ACCOUNT_TYPES.map((account) => {
          const selected = values.accountType === account.value;
          const premium = account.value === 'premium';
          return (
            <button
              key={account.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange('accountType', account.value as AccountType)}
              className={`relative overflow-hidden rounded-2xl border p-6 text-left transition duration-300 hover:-translate-y-0.5 ${
                premium ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white' : 'bg-white text-slate-900'
              } ${selected ? 'border-emerald-500 ring-4 ring-emerald-500/20' : 'border-slate-200 hover:border-slate-300'}`}
            >
              {premium && <span className="absolute right-5 top-5 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-950">Premium</span>}
              {selected && (
                <span className="absolute left-5 top-5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                  <Check className="h-4 w-4" aria-hidden />
                </span>
              )}
              <div className={`space-y-3 ${selected ? 'pt-8' : 'pt-2'}`}>
                <h3 className="text-lg font-bold">{account.label}</h3>
                <p className={`text-sm leading-relaxed ${premium ? 'text-slate-300' : 'text-slate-600'}`}>{account.blurb}</p>
                <ul className={`space-y-1.5 text-sm ${premium ? 'text-slate-200' : 'text-slate-700'}`}>
                  {account.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2">
                      <span className={`h-1 w-1 rounded-full ${premium ? 'bg-amber-300' : 'bg-emerald-500'}`} />
                      {perk}
                    </li>
                  ))}
                </ul>
              </div>
            </button>
          );
        })}
      </div>

      <Field label="Account currency" error={errors.currency} hint="Your balance is held in this currency. Transfers are available between accounts that share it.">
        <select className={inputClass} value={values.currency} onChange={(event) => onChange('currency', event.target.value)}>
          {currencies.map((currency) => (
            <option key={currency.code} value={currency.code}>
              {currency.code} - {currency.name}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

export function PersonalStep({ values, errors, onChange }: StepProps) {
  const countries = useMemo(() => listCountries(), []);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="md:col-span-2">
        <Field label="Full legal name" error={errors.fullName}>
          <input className={inputClass} value={values.fullName} onChange={(event) => onChange('fullName', event.target.value)} autoComplete="name" />
        </Field>
      </div>
      <Field label="Date of birth" error={errors.dateOfBirth}>
        <input type="date" className={inputClass} value={values.dateOfBirth} onChange={(event) => onChange('dateOfBirth', event.target.value)} />
      </Field>
      <Field label="Gender" error={errors.gender}>
        <select className={inputClass} value={values.gender} onChange={(event) => onChange('gender', event.target.value)}>
          <option value="">Select gender</option>
          {GENDER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Nationality" error={errors.nationality}>
        <select className={inputClass} value={values.nationality} onChange={(event) => onChange('nationality', event.target.value)}>
          <option value="">Select nationality</option>
          {countries.map((country) => (
            <option key={country} value={country}>
              {country}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Occupation" error={errors.occupation}>
        <input className={inputClass} value={values.occupation} onChange={(event) => onChange('occupation', event.target.value)} />
      </Field>
      <Field label="Phone number" hint="Optional, include your country code." error={errors.phone}>
        <input type="tel" className={inputClass} value={values.phone} onChange={(event) => onChange('phone', event.target.value)} autoComplete="tel" />
      </Field>
      <div className="md:col-span-2">
        <Field label="Residential address" error={errors.address}>
          <input className={inputClass} value={values.address} onChange={(event) => onChange('address', event.target.value)} autoComplete="street-address" />
        </Field>
      </div>
      <Field label="City" error={errors.city}>
        <input className={inputClass} value={values.city} onChange={(event) => onChange('city', event.target.value)} autoComplete="address-level2" />
      </Field>
      <Field label="State or province" error={errors.state}>
        <input className={inputClass} value={values.state} onChange={(event) => onChange('state', event.target.value)} autoComplete="address-level1" />
      </Field>
    </div>
  );
}

const ID_ACCEPT = Object.keys(ID_MIME_EXTENSIONS).join(',');

function formatBytes(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AccessStep({ values, errors, onChange }: StepProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Email address" error={errors.email} hint="Account details and all alerts will be sent to this address.">
            <input type="email" className={inputClass} value={values.email} onChange={(event) => onChange('email', event.target.value)} autoComplete="email" />
          </Field>
        </div>
        <Field label="Password" error={errors.password} hint="At least 8 characters.">
          <input type="password" className={inputClass} value={values.password} onChange={(event) => onChange('password', event.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword}>
          <input type="password" className={inputClass} value={values.confirmPassword} onChange={(event) => onChange('confirmPassword', event.target.value)} autoComplete="new-password" />
        </Field>
      </div>

      <div className="space-y-2">
        <span className="block text-sm font-semibold text-slate-700">Passport or government ID photo</span>
        <label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-emerald-400 hover:bg-emerald-50/40">
          <input
            type="file"
            accept={ID_ACCEPT}
            className="sr-only"
            onChange={(event) => onChange('idFile', event.target.files?.[0] ?? null)}
          />
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-emerald-600 shadow-sm">
            <FileUp className="h-5 w-5" aria-hidden />
          </span>
          {values.idFile ? (
            <span className="text-sm">
              <span className="block font-semibold text-slate-900">{values.idFile.name}</span>
              <span className="text-slate-500">{formatBytes(values.idFile.size)} - click to replace</span>
            </span>
          ) : (
            <span className="text-sm">
              <span className="block font-semibold text-slate-900">Upload a clear photo of your passport or ID</span>
              <span className="text-slate-500">JPG, PNG, WEBP or PDF, up to 10 MB</span>
            </span>
          )}
        </label>
        {errors.idFile && <span className="block text-xs font-medium text-rose-600">{errors.idFile}</span>}
      </div>

      <div className="space-y-1">
        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={values.acceptTerms}
            onChange={(event) => onChange('acceptTerms', event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          <span>I confirm the information is accurate and I accept the account terms and privacy notice.</span>
        </label>
        {errors.acceptTerms && <span className="block text-xs font-medium text-rose-600">{errors.acceptTerms}</span>}
      </div>
    </div>
  );
}
