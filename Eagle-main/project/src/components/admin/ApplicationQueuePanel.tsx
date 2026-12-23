import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { CARD_KIND_OPTIONS, CARD_NETWORK_OPTIONS, CARD_TIER_OPTIONS, LOAN_OPTIONS } from '@/lib/bankOptions';
import { formatDateTime, formatMoney } from '@/lib/locale';
import { Modal, Notice, Spinner, StatusPill, buttonVariants, inputClass } from '@/components/ui/primitives';
import type { ApplicationStatus, CardApplication, LoanApplication, Profile } from '@/types/bank';

type QueueKind = 'loan' | 'card';
type StatusFilter = 'pending' | 'all';
type Applicant = Pick<Profile, 'id' | 'full_name' | 'currency'>;

interface QueueRow {
  id: string;
  status: ApplicationStatus;
  adminNote: string | null;
  createdAt: string;
  applicant: string;
  headline: string;
  facts: { label: string; value: string }[];
}

const QUEUE_COPY: Record<QueueKind, { title: string; empty: string; table: 'loan_applications' | 'card_applications' }> = {
  loan: { title: 'Loan applications', empty: 'No loan applications here.', table: 'loan_applications' },
  card: { title: 'Card applications', empty: 'No card applications here.', table: 'card_applications' },
};

function labelFor<T extends string>(options: { value: T; label: string }[], value: T): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

function toRow(kind: QueueKind, raw: LoanApplication | CardApplication, applicant: Applicant | undefined): QueueRow {
  const base = {
    id: raw.id,
    status: raw.status,
    adminNote: raw.admin_note,
    createdAt: raw.created_at,
    applicant: applicant?.full_name ?? 'Unknown customer',
  };
  if (kind === 'loan') {
    const loan = raw as LoanApplication;
    return {
      ...base,
      headline: `${labelFor(LOAN_OPTIONS, loan.loan_type)} loan`,
      facts: [
        { label: 'Amount', value: formatMoney(loan.amount, loan.currency) },
        { label: 'Term', value: `${loan.term_months} months` },
        { label: 'Monthly income', value: formatMoney(loan.monthly_income, loan.currency) },
        { label: 'Employment', value: loan.employment_status },
        { label: 'Purpose', value: loan.purpose },
      ],
    };
  }
  const card = raw as CardApplication;
  const currency = applicant?.currency ?? 'USD';
  return {
    ...base,
    headline: `${labelFor(CARD_TIER_OPTIONS, card.card_tier)} ${labelFor(CARD_KIND_OPTIONS, card.card_kind)} card`,
    facts: [
      { label: 'Network', value: labelFor(CARD_NETWORK_OPTIONS, card.network) },
      { label: 'Cardholder', value: card.cardholder_name },
      { label: 'Requested limit', value: formatMoney(card.requested_limit, currency) },
      { label: 'Monthly income', value: formatMoney(card.monthly_income, currency) },
      { label: 'Delivery address', value: card.delivery_address },
    ],
  };
}

export function ApplicationQueuePanel({ kind, onChanged }: { kind: QueueKind; onChanged: () => void }) {
  const copy = QUEUE_COPY[kind];
  const [filter, setFilter] = useState<StatusFilter>('pending');
  const [reviewing, setReviewing] = useState<QueueRow | null>(null);

  const queue = useAsyncData(async () => {
    const [applications, profiles] = await Promise.all([
      supabase.from(copy.table).select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name, currency'),
    ]);
    const rows = (unwrap(applications) ?? []) as (LoanApplication | CardApplication)[];
    const applicants = new Map(((unwrap(profiles) ?? []) as Applicant[]).map((item) => [item.id, item]));
    return rows.map((raw) => toRow(kind, raw, applicants.get(raw.user_id)));
  }, [kind]);

  const rows = (queue.data ?? []).filter((row) => filter === 'all' || row.status === 'pending');

  const handleDone = () => {
    setReviewing(null);
    queue.reload();
    onChanged();
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{copy.title}</h2>
          <p className="text-sm text-slate-500">Approving or rejecting sends the customer a notification.</p>
        </div>
        <div className="inline-flex rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200">
          {(['pending', 'all'] as StatusFilter[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              aria-pressed={filter === option}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition ${
                filter === option ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {queue.loading ? (
        <Spinner label="Loading applications" />
      ) : queue.error ? (
        <div className="space-y-4">
          <Notice tone="error">We could not load applications: {queue.error}</Notice>
          <button type="button" onClick={queue.reload} className={buttonVariants.outline}>
            Try again
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">{copy.empty}</p>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-bold text-slate-900">{row.headline}</p>
                  <p className="text-sm text-slate-500">
                    {row.applicant} - {formatDateTime(row.createdAt)}
                  </p>
                </div>
                <StatusPill status={row.status} />
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {row.facts.slice(0, 4).map((fact) => (
                  <div key={fact.label} className="min-w-0">
                    <dt className="text-slate-500">{fact.label}</dt>
                    <dd className="truncate font-medium text-slate-900">{fact.value}</dd>
                  </div>
                ))}
              </dl>
              {row.status === 'pending' ? (
                <button type="button" onClick={() => setReviewing(row)} className={buttonVariants.dark}>
                  Review application
                </button>
              ) : (
                row.adminNote && <p className="text-sm text-slate-600">Note: {row.adminNote}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {reviewing && <DecisionModal kind={kind} row={reviewing} onClose={() => setReviewing(null)} onDone={handleDone} />}
    </section>
  );
}

function DecisionModal({ kind, row, onClose, onDone }: { kind: QueueKind; row: QueueRow; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (decision: 'approved' | 'rejected') => {
    setSubmitting(true);
    setError(null);
    const { error: rpcError } = kind === 'loan'
      ? await supabase.rpc('admin_decide_loan', { p_loan_id: row.id, p_decision: decision, p_note: note.trim() || null })
      : await supabase.rpc('admin_decide_card', { p_card_id: row.id, p_decision: decision, p_note: note.trim() || null });
    setSubmitting(false);
    if (rpcError) {
      setError('This application could not be updated. It may already have been decided.');
      return;
    }
    onDone();
  };

  return (
    <Modal title={`Review: ${row.headline}`} onClose={onClose}>
      <div className="space-y-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-slate-500">Applicant</dt>
            <dd className="font-semibold text-slate-900">{row.applicant}</dd>
          </div>
          {row.facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-sm text-slate-500">{fact.label}</dt>
              <dd className="font-medium text-slate-900">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <label className="block space-y-2">
          <span className="text-sm font-semibold text-slate-700">Note to the customer (optional)</span>
          <textarea rows={3} maxLength={300} className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex flex-col gap-3 sm:flex-row">
          <button type="button" disabled={submitting} onClick={() => decide('approved')} className={`${buttonVariants.primary} flex-1`}>
            <Check className="h-4 w-4" aria-hidden />
            Approve
          </button>
          <button type="button" disabled={submitting} onClick={() => decide('rejected')} className={`${buttonVariants.outline} flex-1`}>
            <X className="h-4 w-4" aria-hidden />
            Reject
          </button>
        </div>
      </div>
    </Modal>
  );
}
