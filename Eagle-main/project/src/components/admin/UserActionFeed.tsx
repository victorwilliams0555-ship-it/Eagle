import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { formatDateTime } from '@/lib/locale';
import { matchesCustomerQuery, readCustomerRef, useAutoReload } from '@/lib/customerActivity';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';

type ActivityKind = 'session_started' | 'tab_viewed' | 'signed_out' | 'transaction' | 'profile_updated';

interface ActivityRow {
  id: number;
  kind: ActivityKind;
  description: string;
  created_at: string;
  profiles: unknown;
}

const KIND_LABELS: Record<ActivityKind, string> = {
  session_started: 'Signed in',
  tab_viewed: 'Dashboard view',
  signed_out: 'Signed out',
  transaction: 'Transaction',
  profile_updated: 'Profile change',
};

const KIND_TONES: Record<ActivityKind, string> = {
  session_started: 'bg-sky-100 text-sky-800',
  tab_viewed: 'bg-slate-100 text-slate-700',
  signed_out: 'bg-slate-200 text-slate-700',
  transaction: 'bg-emerald-100 text-emerald-800',
  profile_updated: 'bg-amber-100 text-amber-800',
};

export function UserActionFeed({ query }: { query: string }) {
  const activity = useAsyncData(async () => {
    const result = await supabase
      .from('user_activity')
      .select('id, kind, description, created_at, profiles(full_name, email, account_number)')
      .order('created_at', { ascending: false })
      .limit(500);
    return (unwrap(result) ?? []) as ActivityRow[];
  }, []);
  useAutoReload(activity.reload);

  if (activity.loading && !activity.data) return <Spinner label="Loading customer actions" />;
  if (activity.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not load customer actions: {activity.error}</Notice>
        <button type="button" onClick={activity.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const entries = (activity.data ?? [])
    .map((row) => ({ row, customer: readCustomerRef(row.profiles) }))
    .filter(({ customer }) => matchesCustomerQuery(customer, query));

  if (entries.length === 0) {
    return (
      <p className="rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
        No customer actions match your search yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <p className="border-b border-slate-100 bg-slate-50 px-6 py-3 text-sm text-slate-600">
        The {entries.length} most recent actions, newest first. Includes dashboard views, sign-ins, transactions and profile changes.
      </p>
      <ul className="divide-y divide-slate-100">
        {entries.map(({ row, customer }) => (
          <li key={row.id} className="grid gap-3 px-6 py-4 sm:grid-cols-[10rem_1fr_11rem] sm:items-center sm:gap-6">
            <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${KIND_TONES[row.kind]}`}>{KIND_LABELS[row.kind]}</span>
            <div className="min-w-0">
              <p className="text-sm text-slate-900">
                <span className="font-semibold">{customer.full_name}</span> {row.description}
              </p>
              <p className="truncate text-xs text-slate-500">{customer.email}</p>
            </div>
            <p className="text-xs text-slate-500 sm:text-right">{formatDateTime(row.created_at)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
