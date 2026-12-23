import { useState } from 'react';
import { Search } from 'lucide-react';
import { UserActionFeed } from '@/components/admin/UserActionFeed';
import { UserSessionsTable } from '@/components/admin/UserSessionsTable';
import { inputClass } from '@/components/ui/primitives';

type ActivityView = 'sessions' | 'actions';

const VIEWS: { key: ActivityView; label: string }[] = [
  { key: 'sessions', label: 'Sessions' },
  { key: 'actions', label: 'Actions' },
];

export function UserActivityPanel() {
  const [view, setView] = useState<ActivityView>('sessions');
  const [query, setQuery] = useState('');

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Customer activity</h2>
          <p className="text-sm text-slate-500">Dashboard sessions and every action customers take. Refreshes every 30 seconds.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div role="tablist" aria-label="Activity view" className="inline-flex rounded-full bg-white p-1 ring-1 ring-slate-200">
            {VIEWS.map(({ key, label }) => {
              const active = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setView(key)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <label className="relative block sm:w-72">
            <span className="sr-only">Search customers</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="search"
              className={`${inputClass} pl-10`}
              placeholder="Search name, email or account"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
      </div>

      {view === 'sessions' ? <UserSessionsTable query={query} /> : <UserActionFeed query={query} />}
    </section>
  );
}
