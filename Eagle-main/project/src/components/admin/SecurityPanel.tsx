import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { formatDateTime } from '@/lib/locale';
import { useAutoReload } from '@/lib/customerActivity';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';
import { ShieldAlert, ShieldCheck, AlertTriangle, Lock, Clock } from 'lucide-react';

interface FailedAttempt {
  id: number;
  attempted_identifier: string;
  attempted_email: string | null;
  ip_hint: string | null;
  user_agent: string | null;
  reason: string;
  locked_out: boolean;
  created_at: string;
}

const REASON_LABELS: Record<string, string> = {
  invalid_credentials: 'Wrong credentials',
  user_not_found: 'Unknown user',
  too_many_requests: 'Rate limited',
  locked_out: 'Account locked',
  other: 'Other error',
};

const REASON_TONES: Record<string, string> = {
  invalid_credentials: 'bg-amber-100 text-amber-800',
  user_not_found: 'bg-slate-200 text-slate-700',
  too_many_requests: 'bg-rose-100 text-rose-800',
  locked_out: 'bg-rose-900 text-rose-100',
  other: 'bg-slate-100 text-slate-600',
};

function describeDevice(ua: string | null): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  return `${browser} on ${os}`;
}

export function SecurityPanel() {
  const attempts = useAsyncData(async () => {
    const { data, error } = await supabase.rpc('get_failed_sign_in_summary');
    if (error) throw new Error(error.message);
    return (data ?? []) as FailedAttempt[];
  }, []);
  useAutoReload(attempts.reload);

  if (attempts.loading && !attempts.data) return <Spinner label="Loading security events" />;
  if (attempts.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not load security events: {attempts.error}</Notice>
        <button type="button" onClick={attempts.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const entries = attempts.data ?? [];
  const lockouts = entries.filter((e) => e.locked_out);
  const last24h = entries.filter((e) => Date.now() - new Date(e.created_at).getTime() < 24 * 60 * 60 * 1000);
  const uniqueTargets = new Set(entries.map((e) => e.attempted_email ?? e.attempted_identifier));

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Security</h2>
        <p className="text-sm text-slate-500">Failed sign-in attempts and account lockouts. Refreshes every 30 seconds.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={<AlertTriangle className="h-5 w-5" />}
          label="Failed attempts"
          value={entries.length}
          tone="amber"
        />
        <StatCard
          icon={<Lock className="h-5 w-5" />}
          label="Lockouts triggered"
          value={lockouts.length}
          tone="rose"
        />
        <StatCard
          icon={<Clock className="h-5 w-5" />}
          label="In the last 24 hours"
          value={last24h.length}
          tone="slate"
        />
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-emerald-200 bg-emerald-50 py-14 text-center">
          <ShieldCheck className="h-8 w-8 text-emerald-600" aria-hidden />
          <p className="text-sm font-medium text-emerald-800">No failed sign-in attempts have been recorded.</p>
          <p className="text-xs text-emerald-700">The admin panel is secure. Failed logins will appear here in real time.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">When</th>
                  <th className="px-5 py-3 font-semibold">Attempted user</th>
                  <th className="px-5 py-3 font-semibold">Reason</th>
                  <th className="px-5 py-3 font-semibold">Locked out</th>
                  <th className="px-5 py-3 font-semibold">Source</th>
                  <th className="px-5 py-3 font-semibold">Device</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry.id} className={`transition hover:bg-slate-50 ${entry.locked_out ? 'bg-rose-50/40' : ''}`}>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-700">{formatDateTime(entry.created_at)}</td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-900">{entry.attempted_identifier}</p>
                      {entry.attempted_email && <p className="text-xs text-slate-500">{entry.attempted_email}</p>}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${REASON_TONES[entry.reason] ?? REASON_TONES.other}`}>
                        {REASON_LABELS[entry.reason] ?? entry.reason}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {entry.locked_out ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Yes
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">No</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">{entry.ip_hint ?? '—'}</td>
                    <td className="px-5 py-4 text-xs text-slate-500">{describeDevice(entry.user_agent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {uniqueTargets.size > 0 && (
        <p className="text-xs text-slate-500">
          {uniqueTargets.size} distinct {uniqueTargets.size === 1 ? 'account' : 'accounts'} targeted across {entries.length} {entries.length === 1 ? 'attempt' : 'attempts'}.
        </p>
      )}
    </section>
  );
}

function StatCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone: 'amber' | 'rose' | 'slate' }) {
  const tones = {
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    rose: 'border-rose-200 bg-rose-50 text-rose-900',
    slate: 'border-slate-200 bg-slate-50 text-slate-900',
  };
  return (
    <div className={`flex items-center gap-4 rounded-2xl border p-5 ${tones[tone]}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/60">{icon}</span>
      <div>
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs font-medium opacity-80">{label}</p>
      </div>
    </div>
  );
}
