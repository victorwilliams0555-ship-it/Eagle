import { useState, type FormEvent } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { useRoute } from '@/lib/navigation';
import { EMPLOYMENT_OPTIONS, LOAN_OPTIONS } from '@/lib/bankOptions';
import { formatMoney } from '@/lib/locale';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';
import { ApplicationStatusList, type ApplicationItem } from '@/components/dashboard/ApplicationStatusList';
import type { LoanApplication, LoanType, Profile } from '@/types/bank';

const TERM_OPTIONS = [12, 24, 36, 60, 120, 240, 360];
const LOAN_VALUES = LOAN_OPTIONS.map((option) => option.value);

export function LoanPanel({ profile }: { profile: Profile }) {
  const { params } = useRoute();
  const requestedType = params.get('type');
  const [loanType, setLoanType] = useState<LoanType>(
    LOAN_VALUES.includes(requestedType as LoanType) ? (requestedType as LoanType) : 'personal',
  );
  const [amount, setAmount] = useState('');
  const [termMonths, setTermMonths] = useState(36);
  const [purpose, setPurpose] = useState('');
  const [employment, setEmployment] = useState(EMPLOYMENT_OPTIONS[0]);
  const [income, setIncome] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const applications = useAsyncData(async () => {
    const result = await supabase.from('loan_applications').select('*').order('created_at', { ascending: false });
    return (unwrap(result) ?? []) as LoanApplication[];
  }, [profile.id]);

  const selected = LOAN_OPTIONS.find((option) => option.value === loanType) ?? LOAN_OPTIONS[0];

  const items: ApplicationItem[] | null = applications.data?.map((loan) => ({
    id: loan.id,
    title: `${loan.loan_type.charAt(0).toUpperCase()}${loan.loan_type.slice(1)} loan`,
    detail: `${formatMoney(loan.amount, loan.currency)} over ${loan.term_months} months - ${loan.purpose}`,
    status: loan.status,
    note: loan.admin_note,
    createdAt: loan.created_at,
  })) ?? null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const value = Number(amount);
    const monthlyIncome = Number(income);
    if (!Number.isFinite(value) || value <= 0) return setError('Enter the amount you would like to borrow.');
    if (value > selected.maxAmount) {
      return setError(`The maximum for a ${selected.label.toLowerCase()} is ${formatMoney(selected.maxAmount, 'USD')}.`);
    }
    if (!purpose.trim()) return setError('Tell us what the loan is for.');
    if (income.trim() === '' || !Number.isFinite(monthlyIncome) || monthlyIncome < 0) {
      return setError('Enter your monthly income.');
    }

    setSubmitting(true);
    const { error: insertError } = await supabase.from('loan_applications').insert({
      loan_type: loanType,
      amount: value,
      currency: profile.currency,
      term_months: termMonths,
      purpose: purpose.trim(),
      employment_status: employment,
      monthly_income: monthlyIncome,
    });
    setSubmitting(false);
    if (insertError) {
      setError('We could not submit your loan application. Please try again.');
      return;
    }
    setSuccess('Your loan application has been submitted. You will be notified of the decision.');
    setAmount('');
    setPurpose('');
    setIncome('');
    applications.reload();
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Apply for a loan</h2>
          <p className="mt-1 text-sm text-slate-600">Pick the loan that fits your goal. Decisions are made by our lending team.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {LOAN_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={loanType === option.value}
              onClick={() => setLoanType(option.value)}
              className={`rounded-2xl border p-4 text-left transition ${loanType === option.value ? 'border-emerald-500 bg-emerald-50 ring-4 ring-emerald-500/15' : 'border-slate-200 hover:border-slate-300'}`}
            >
              <span className="block text-sm font-bold text-slate-900">{option.label}</span>
              <span className="block text-xs text-emerald-700">{option.rate}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Field label={`Amount (${profile.currency})`} hint={`Up to ${formatMoney(selected.maxAmount, 'USD')} for this loan type.`}>
            <input type="number" min="0" step="100" className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="10000" />
          </Field>
          <Field label="Repayment term">
            <select className={inputClass} value={termMonths} onChange={(event) => setTermMonths(Number(event.target.value))}>
              {TERM_OPTIONS.map((months) => (
                <option key={months} value={months}>
                  {months} months
                </option>
              ))}
            </select>
          </Field>
          <Field label="Employment status">
            <select className={inputClass} value={employment} onChange={(event) => setEmployment(event.target.value)}>
              {EMPLOYMENT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Monthly income (${profile.currency})`}>
            <input type="number" min="0" step="100" className={inputClass} value={income} onChange={(event) => setIncome(event.target.value)} placeholder="4000" />
          </Field>
          <div className="md:col-span-2">
            <Field label="Purpose of the loan">
              <input className={inputClass} value={purpose} maxLength={200} onChange={(event) => setPurpose(event.target.value)} placeholder="Home renovation, vehicle purchase, tuition..." />
            </Field>
          </div>
        </div>

        {error && <Notice tone="error">{error}</Notice>}
        {success && <Notice tone="success">{success}</Notice>}

        <button type="submit" disabled={submitting} className={`${buttonVariants.primary} w-full sm:w-auto`}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {submitting ? 'Submitting...' : 'Submit loan application'}
          {!submitting && <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
      </form>

      <ApplicationStatusList
        heading="Your loan applications"
        items={items}
        loading={applications.loading}
        error={applications.error}
        onRetry={applications.reload}
      />
    </div>
  );
}
