import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { formatAccountNumber } from '@/lib/accountNumber';
import { AdjustBalanceModal } from '@/components/admin/AdjustBalanceModal';
import { ManageAccountModal } from '@/components/admin/ManageAccountModal';
import { CustomCodesModal } from '@/components/admin/CustomCodesModal';
import { CustomerProfileModal } from '@/components/admin/CustomerProfileModal';
import { formatMoney } from '@/lib/locale';
import { Notice, Spinner, StatusPill, buttonVariants, inputClass } from '@/components/ui/primitives';
import type { Profile, ProfileStatus } from '@/types/bank';

type StatusFilter = 'all' | ProfileStatus;

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All users' },
  { key: 'pending', label: 'New' },
  { key: 'active', label: 'Active' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'rejected', label: 'Rejected' },
];

export function CustomersPanel({ onChanged }: { onChanged: () => void }) {
  const customers = useAsyncData(async () => {
    const result = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    return (unwrap(result) ?? []) as Profile[];
  }, []);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [managing, setManaging] = useState<Profile | null>(null);
  const [adjusting, setAdjusting] = useState<Profile | null>(null);
  const [coding, setCoding] = useState<Profile | null>(null);
  const [viewing, setViewing] = useState<Profile | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const counts = useMemo(() => {
    const rows = customers.data ?? [];
    const tally: Partial<Record<StatusFilter, number>> = { all: rows.length };
    for (const row of rows) tally[row.status] = (tally[row.status] ?? 0) + 1;
    return tally;
  }, [customers.data]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const digits = needle.replace(/\s/g, '');
    return (customers.data ?? []).filter((row) => {
      if (filter !== 'all' && row.status !== filter) return false;
      if (!needle) return true;
      return (
        row.full_name.toLowerCase().includes(needle) ||
        row.email.toLowerCase().includes(needle) ||
        (digits.length > 0 && (row.account_number ?? '').includes(digits))
      );
    });
  }, [customers.data, query, filter]);

  if (customers.loading) return <Spinner label="Loading customers" />;
  if (customers.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not load customers: {customers.error}</Notice>
        <button type="button" onClick={customers.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const refresh = () => {
    customers.reload();
    onChanged();
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">All customers</h2>
          <p className="text-sm text-slate-500">Review, activate, suspend, block or delete any account.</p>
        </div>
        <label className="relative w-full xl:w-80">
          <span className="sr-only">Search customers</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className={`${inputClass} pl-9`}
            placeholder="Search name, email or account number"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SlidersHorizontal className="mr-1 h-4 w-4 text-slate-400" aria-hidden />
        {FILTERS.map(({ key, label }) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(key)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                active ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300'
              }`}
            >
              {label} <span className={active ? 'text-emerald-300' : 'text-slate-400'}>{counts[key] ?? 0}</span>
            </button>
          );
        })}
      </div>

      {notice && <Notice tone="success">{notice}</Notice>}

      <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3 font-semibold">Customer</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 font-semibold">Account</th>
              <th className="px-5 py-3 text-right font-semibold">Balance</th>
              <th className="px-5 py-3 text-right font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((row) => (
              <tr key={row.id} className="transition hover:bg-slate-50">
                <td className="px-5 py-4">
                  <p className="font-semibold text-slate-900">{row.full_name}</p>
                  <p className="text-xs text-slate-500">{row.email}</p>
                </td>
                <td className="px-5 py-4">
                  <StatusPill status={row.status} />
                </td>
                <td className="px-5 py-4 font-mono text-slate-700">{formatAccountNumber(row.account_number)}</td>
                <td className="px-5 py-4 text-right font-semibold text-slate-900">
                  {row.account_number ? formatMoney(row.balance, row.currency) : '-'}
                </td>
                <td className="px-5 py-4">
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setViewing(row)} className={buttonVariants.outline}>
                      Profile
                    </button>
                    <button type="button" onClick={() => setManaging(row)} className={buttonVariants.dark}>
                      Manage
                    </button>
                    <button type="button" onClick={() => setCoding(row)} className={buttonVariants.outline}>
                      Codes
                    </button>
                    {row.status === 'active' && (
                      <button type="button" onClick={() => setAdjusting(row)} className={buttonVariants.outline}>
                        Adjust balance
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && <p className="py-12 text-center text-sm text-slate-500">No customers match these filters.</p>}
      </div>

      {viewing && <CustomerProfileModal customer={viewing} onClose={() => setViewing(null)} />}

      {coding && (
        <CustomCodesModal
          customer={coding}
          onClose={() => setCoding(null)}
          onDone={(message) => {
            setCoding(null);
            setNotice(message);
          }}
        />
      )}

      {managing && (
        <ManageAccountModal
          customer={managing}
          onClose={() => setManaging(null)}
          onDone={(message) => {
            setManaging(null);
            setNotice(message);
            refresh();
          }}
        />
      )}

      {adjusting && (
        <AdjustBalanceModal
          customer={adjusting}
          onClose={() => setAdjusting(null)}
          onDone={(message) => {
            setAdjusting(null);
            setNotice(message);
            refresh();
          }}
        />
      )}
    </section>
  );
}
