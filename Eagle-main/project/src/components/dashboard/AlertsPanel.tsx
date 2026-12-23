import { useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { formatDateTime } from '@/lib/locale';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';
import type { AppNotification } from '@/types/bank';

export function AlertsPanel({ userId }: { userId: string }) {
  const alerts = useAsyncData(async () => {
    const result = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100);
    return (unwrap(result) ?? []) as AppNotification[];
  }, [userId]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const unreadCount = alerts.data?.filter((item) => !item.is_read).length ?? 0;

  const markAllRead = async () => {
    setBusy(true);
    setActionError(null);
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    setBusy(false);
    if (error) {
      setActionError('We could not update your alerts. Please try again.');
      return;
    }
    alerts.reload();
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Alerts</h2>
          <p className="text-sm text-slate-500">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button type="button" onClick={markAllRead} disabled={busy} className={buttonVariants.outline}>
            <CheckCheck className="h-4 w-4" aria-hidden />
            Mark all as read
          </button>
        )}
      </div>

      {actionError && <div className="mb-4"><Notice tone="error">{actionError}</Notice></div>}

      {alerts.loading ? (
        <Spinner label="Loading alerts" />
      ) : alerts.error ? (
        <div className="space-y-4">
          <Notice tone="error">We could not load your alerts: {alerts.error}</Notice>
          <button type="button" onClick={alerts.reload} className="text-sm font-semibold text-emerald-700 hover:text-emerald-600">
            Try again
          </button>
        </div>
      ) : alerts.data && alerts.data.length > 0 ? (
        <ul className="space-y-3">
          {alerts.data.map((item) => (
            <AlertRow key={item.id} item={item} onRead={alerts.reload} onError={setActionError} />
          ))}
        </ul>
      ) : (
        <p className="py-10 text-center text-sm text-slate-500">You have no alerts yet.</p>
      )}
    </section>
  );
}

function AlertRow({ item, onRead, onError }: { item: AppNotification; onRead: () => void; onError: (message: string) => void }) {
  const markRead = async () => {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', item.id);
    if (error) {
      onError('We could not update that alert. Please try again.');
      return;
    }
    onRead();
  };

  return (
    <li className={`rounded-2xl border p-5 transition ${item.is_read ? 'border-slate-200 bg-white' : 'border-emerald-200 bg-emerald-50/60'}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="font-semibold text-slate-900">{item.title}</p>
          <p className="text-sm leading-relaxed text-slate-600">{item.body}</p>
          <p className="text-xs text-slate-500">{formatDateTime(item.created_at)}</p>
        </div>
        {!item.is_read && (
          <button type="button" onClick={markRead} className="shrink-0 text-xs font-semibold text-emerald-700 hover:text-emerald-600">
            Mark read
          </button>
        )}
      </div>
    </li>
  );
}
