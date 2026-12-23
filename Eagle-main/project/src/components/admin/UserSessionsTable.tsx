import { Monitor, Smartphone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { formatDateTime } from '@/lib/locale';
import { matchesCustomerQuery, readCustomerRef, useAutoReload } from '@/lib/customerActivity';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';

interface SessionRow {
  id: string;
  started_at: string;
  last_seen_at: string;
  ended_at: string | null;
  user_agent: string | null;
  profiles: unknown;
}

const ONLINE_WINDOW_MS = 3 * 60_000;

function describeDevice(userAgent: string | null): { label: string; mobile: boolean } {
  const ua = userAgent ?? '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Unknown browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  return { label: `${browser} on ${os}`, mobile: /Mobi|Android|iPhone|iPad/i.test(ua) };
}

function formatDuration(startedAt: string, endedAt: string): string {
  const minutes = Math.max(0, Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

type SessionState = 'online' | 'inactive' | 'signed_out';

function sessionState(row: SessionRow, now: number): SessionState {
  if (row.ended_at) return 'signed_out';
  return now - new Date(row.last_seen_at).getTime() <= ONLINE_WINDOW_MS ? 'online' : 'inactive';
}

const STATE_LABELS: Record<SessionState, string> = {
  online: 'Online now',
  inactive: 'Inactive',
  signed_out: 'Signed out',
};

const STATE_TONES: Record<SessionState, string> = {
  online: 'bg-emerald-100 text-emerald-800',
  inactive: 'bg-amber-100 text-amber-800',
  signed_out: 'bg-slate-200 text-slate-700',
};

export function UserSessionsTable({ query }: { query: string }) {
  const sessions = useAsyncData(async () => {
    const result = await supabase
      .from('user_sessions')
      .select('id, started_at, last_seen_at, ended_at, user_agent, profiles(full_name, email, account_number)')
      .order('last_seen_at', { ascending: false })
      .limit(300);
    return (unwrap(result) ?? []) as SessionRow[];
  }, []);
  useAutoReload(sessions.reload);

  if (sessions.loading && !sessions.data) return <Spinner label="Loading sessions" />;
  if (sessions.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not load customer sessions: {sessions.error}</Notice>
        <button type="button" onClick={sessions.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const now = Date.now();
  const rows = (sessions.data ?? [])
    .map((row) => ({ row, customer: readCustomerRef(row.profiles) }))
    .filter(({ customer }) => matchesCustomerQuery(customer, query));
  const onlineCount = rows.filter(({ row }) => sessionState(row, now) === 'online').length;

  if (rows.length === 0) {
    return (
      <p className="rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
        No customer sessions match your search yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        <span className="font-semibold text-slate-900">{onlineCount}</span> customer{onlineCount === 1 ? '' : 's'} online now. Showing the {rows.length} most recent sessions.
      </p>
      <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3 font-semibold">Customer</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 font-semibold">Started</th>
              <th className="px-5 py-3 font-semibold">Last active</th>
              <th className="px-5 py-3 font-semibold">Duration</th>
              <th className="px-5 py-3 font-semibold">Device</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ row, customer }) => {
              const state = sessionState(row, now);
              const device = describeDevice(row.user_agent);
              return (
                <tr key={row.id} className="transition hover:bg-slate-50">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-slate-900">{customer.full_name}</p>
                    <p className="text-xs text-slate-500">{customer.email}</p>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${STATE_TONES[state]}`}>
                      {state === 'online' && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />}
                      {STATE_LABELS[state]}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-slate-700">{formatDateTime(row.started_at)}</td>
                  <td className="px-5 py-4 text-slate-700">{formatDateTime(row.last_seen_at)}</td>
                  <td className="px-5 py-4 text-slate-700">{formatDuration(row.started_at, row.ended_at ?? row.last_seen_at)}</td>
                  <td className="px-5 py-4 text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      {device.mobile ? <Smartphone className="h-4 w-4 text-slate-400" aria-hidden /> : <Monitor className="h-4 w-4 text-slate-400" aria-hidden />}
                      {device.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
