import { useState, type ReactNode } from 'react';
import { Activity, ClipboardList, CreditCard, HandCoins, KeyRound, Landmark, Loader2, LogOut, ShieldAlert, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useAsyncData } from '@/lib/useAsyncData';
import { Notice } from '@/components/ui/primitives';
import { AdminSignInForm } from '@/components/admin/AdminSignInForm';
import { AuditLogPanel } from '@/components/admin/AuditLogPanel';
import { RecoveryCodePanel } from '@/components/admin/RecoveryCodePanel';
import { PendingAccountsPanel } from '@/components/admin/PendingAccountsPanel';
import { CustomersPanel } from '@/components/admin/CustomersPanel';
import { ApplicationQueuePanel } from '@/components/admin/ApplicationQueuePanel';
import { UserActivityPanel } from '@/components/admin/UserActivityPanel';
import { SecurityPanel } from '@/components/admin/SecurityPanel';
import { ChangePasswordPanel } from '@/components/admin/ChangePasswordPanel';

type AdminTab = 'accounts' | 'customers' | 'sessions' | 'loans' | 'cards' | 'activity' | 'security' | 'password' | 'recovery';

const TABS: { key: AdminTab; label: string; icon: typeof Users }[] = [
  { key: 'accounts', label: 'Account approvals', icon: UserCheck },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'sessions', label: 'Customer activity', icon: Activity },
  { key: 'loans', label: 'Loans', icon: HandCoins },
  { key: 'cards', label: 'Cards', icon: CreditCard },
  { key: 'activity', label: 'Activity log', icon: ClipboardList },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'password', label: 'Change password', icon: KeyRound },
  { key: 'recovery', label: 'Recovery code', icon: KeyRound },
];

export function AdminPage() {
  const { session, profile, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" aria-label="Loading admin panel" />
      </div>
    );
  }

  if (!session) return <AdminSignInForm />;

  if (!profile?.is_admin) {
    return (
      <AdminFrame onSignOut={signOut}>
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" aria-hidden />
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Admin access only</h1>
          <p className="mt-2 text-sm text-slate-600">This account does not have administrator permissions.</p>
        </div>
      </AdminFrame>
    );
  }

  return <AdminConsole onSignOut={signOut} />;
}

function AdminConsole({ onSignOut }: { onSignOut: () => Promise<void> }) {
  const [tab, setTab] = useState<AdminTab>('accounts');
  const counts = useAsyncData(async () => {
    const [accounts, loans, cards] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('loan_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('card_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ]);
    for (const result of [accounts, loans, cards]) {
      if (result.error) throw new Error(result.error.message);
    }
    return { accounts: accounts.count ?? 0, loans: loans.count ?? 0, cards: cards.count ?? 0 };
  }, []);

  const pendingFor: Partial<Record<AdminTab, number>> = {
    accounts: counts.data?.accounts,
    loans: counts.data?.loans,
    cards: counts.data?.cards,
  };

  return (
    <AdminFrame onSignOut={onSignOut}>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Control panel</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Eagle Federal Credit Union administration</h1>
        </div>
      </div>

      {counts.error && (
        <div className="mb-6">
          <Notice tone="error">We could not load pending totals: {counts.error}</Notice>
        </div>
      )}

      <nav aria-label="Admin sections" className="mb-8 flex gap-2 overflow-x-auto pb-2">
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          const pending = pendingFor[key] ?? 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-current={active ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                active ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/15' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
              {pending > 0 && (
                <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-xs font-bold text-slate-950">{pending}</span>
              )}
            </button>
          );
        })}
      </nav>

      {tab === 'accounts' && <PendingAccountsPanel onChanged={counts.reload} />}
      {tab === 'customers' && <CustomersPanel onChanged={counts.reload} />}
      {tab === 'sessions' && <UserActivityPanel />}
      {tab === 'loans' && <ApplicationQueuePanel kind="loan" onChanged={counts.reload} />}
      {tab === 'cards' && <ApplicationQueuePanel kind="card" onChanged={counts.reload} />}
      {tab === 'activity' && <AuditLogPanel />}
      {tab === 'security' && <SecurityPanel />}
      {tab === 'password' && <ChangePasswordPanel />}
      {tab === 'recovery' && <RecoveryCodePanel />}
    </AdminFrame>
  );
}

function AdminFrame({ children, onSignOut }: { children: ReactNode; onSignOut: () => Promise<void> }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Landmark className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <p className="text-sm font-bold leading-tight text-slate-900">Eagle Federal Credit Union</p>
              <p className="text-xs uppercase tracking-widest text-emerald-700">Admin console</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
