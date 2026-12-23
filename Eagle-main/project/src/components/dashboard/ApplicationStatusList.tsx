import { StatusPill, Spinner, Notice } from '@/components/ui/primitives';
import { formatDate } from '@/lib/locale';
import type { ApplicationStatus } from '@/types/bank';

export interface ApplicationItem {
  id: string;
  title: string;
  detail: string;
  status: ApplicationStatus;
  note: string | null;
  createdAt: string;
}

interface ApplicationStatusListProps {
  heading: string;
  items: ApplicationItem[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function ApplicationStatusList({ heading, items, loading, error, onRetry }: ApplicationStatusListProps) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="mb-6 text-lg font-bold text-slate-900">{heading}</h2>
      {loading ? (
        <Spinner label="Loading requests" />
      ) : error ? (
        <div className="space-y-4">
          <Notice tone="error">We could not load your requests: {error}</Notice>
          <button type="button" onClick={onRetry} className="text-sm font-semibold text-emerald-700 hover:text-emerald-600">
            Try again
          </button>
        </div>
      ) : items && items.length > 0 ? (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-slate-900">{item.title}</p>
                <p className="text-sm text-slate-600">{item.detail}</p>
                <p className="text-xs text-slate-500">Submitted {formatDate(item.createdAt)}</p>
                {item.note && <p className="text-sm text-slate-700">Note from the bank: {item.note}</p>}
              </div>
              <div className="shrink-0">
                <StatusPill status={item.status} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-8 text-center text-sm text-slate-500">Nothing submitted yet.</p>
      )}
    </section>
  );
}
