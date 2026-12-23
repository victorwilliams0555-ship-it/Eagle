import { ClipboardList } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { formatDateTime } from '@/lib/locale';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';

interface AuditEntry {
  id: string;
  admin_name: string;
  action: 'account_status_changed' | 'balance_adjusted' | 'loan_decided' | 'card_decided';
  target_name: string;
  details: string;
  created_at: string;
}

const ACTION_LABELS: Record<AuditEntry['action'], string> = {
  account_status_changed: 'Account status',
  balance_adjusted: 'Balance adjustment',
  loan_decided: 'Loan decision',
  card_decided: 'Card decision',
};

const ACTION_TONES: Record<AuditEntry['action'], string> = {
  account_status_changed: 'bg-sky-100 text-sky-800',
  balance_adjusted: 'bg-emerald-100 text-emerald-800',
  loan_decided: 'bg-amber-100 text-amber-800',
  card_decided: 'bg-rose-100 text-rose-800',
};

export function AuditLogPanel() {
  const log = useAsyncData(async () => {
    const result = await supabase
      .from('admin_audit_log')
      .select('id, admin_name, action, target_name, details, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    return (unwrap(result) ?? []) as AuditEntry[];
  }, []);

  if (log.loading) return <Spinner label="Loading activity" />;
  if (log.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not load the activity log: {log.error}</Notice>
        <button type="button" onClick={log.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const entries = log.data ?? [];

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Activity log</h2>
        <p className="text-sm text-slate-500">The 200 most recent actions taken by administrators, newest first.</p>
      </div>
      {entries.length === 0 ? (
        <p className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
          <ClipboardList className="h-6 w-6 text-slate-400" aria-hidden />
          No administrator activity has been recorded yet.
        </p>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <ul className="divide-y divide-slate-100">
            {entries.map((entry) => (
              <li key={entry.id} className="grid gap-3 px-6 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
                <div className="space-y-2">
                  <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${ACTION_TONES[entry.action]}`}>
                    {ACTION_LABELS[entry.action]}
                  </span>
                  <p className="text-xs text-slate-500">{formatDateTime(entry.created_at)}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-slate-900">
                    <span className="font-semibold">{entry.admin_name}</span> acted on <span className="font-semibold">{entry.target_name}</span>
                  </p>
                  <p className="text-sm text-slate-600">{entry.details}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
