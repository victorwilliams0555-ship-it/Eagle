import { useEffect, type ComponentType, type ReactNode } from 'react';
import { Banknote, Bell, Coins, CreditCard, HandCoins, Home, Loader2, LogOut, Send, Settings, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useRoute, navigate } from '@/lib/navigation';
import { buttonVariants, Notice } from '@/components/ui/primitives';
import { SiteHeader } from '@/components/site/SiteHeader';
import { AccountOverview } from '@/components/dashboard/AccountOverview';
import { AccountStatusScreen } from '@/components/dashboard/AccountStatusScreen';
import { AlertsPanel } from '@/components/dashboard/AlertsPanel';
import { CardPanel } from '@/components/dashboard/CardPanel';
import { CryptoPanel } from '@/components/dashboard/CryptoPanel';
import { LoanPanel } from '@/components/dashboard/LoanPanel';
import { ProfilePanel } from '@/components/dashboard/ProfilePanel';
import { SettingsPanel } from '@/components/dashboard/SettingsPanel';
import { TransferPanel } from '@/components/dashboard/TransferPanel';
import { WithdrawPanel } from '@/components/dashboard/WithdrawPanel';
import { recordSignOut, useUserSessionTracking } from '@/lib/useUserSessionTracking';
import type { Profile } from '@/types/bank';

type TabKey = 'overview' | 'transfer' | 'withdraw' | 'crypto' | 'cards' | 'loans' | 'alerts' | 'profile' | 'settings';

const TABS: { key: TabKey; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { key: 'overview', label: 'Overview', icon: Home },
  { key: 'transfer', label: 'Transfer', icon: Send },
  { key: 'withdraw', label: 'Withdraw', icon: Banknote },
  { key: 'crypto', label: 'Crypto', icon: Coins },
  { key: 'cards', label: 'Cards', icon: CreditCard },
  { key: 'loans', label: 'Loans', icon: HandCoins },
  { key: 'alerts', label: 'Alerts', icon: Bell },
  { key: 'profile', label: 'Profile', icon: UserRound },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const TAB_KEYS = TABS.map((tab) => tab.key);

export function DashboardPage() {
  const { session, profile, profileError, loading, refreshProfile, signOut } = useAuth();
  const { params } = useRoute();
  const requestedTab = params.get('tab');
  const activeTab: TabKey = TAB_KEYS.includes(requestedTab as TabKey) ? (requestedTab as TabKey) : 'overview';

  useEffect(() => {
    if (!loading && !session) navigate('/sign-in?next=/dashboard');
  }, [loading, session]);

  const activeTabLabel = TABS.find((tab) => tab.key === activeTab)?.label ?? 'Overview';
  useUserSessionTracking(Boolean(session && profile?.status === 'active'), activeTabLabel);

  const endSession = async () => {
    await recordSignOut();
    await signOut();
  };

  if (loading) {
    return (
      <DashboardFrame>
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" aria-label="Loading your account" />
        </div>
      </DashboardFrame>
    );
  }

  if (!session) {
    return (
      <DashboardFrame>
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" aria-label="Redirecting to sign in" />
        </div>
      </DashboardFrame>
    );
  }

  if (profileError) {
    return (
      <DashboardFrame>
        <div className="mx-auto max-w-lg space-y-4">
          <Notice tone="error">We could not load your account. Please check your connection and try again.</Notice>
          <button type="button" onClick={refreshProfile} className={buttonVariants.outline}>
            Try again
          </button>
        </div>
      </DashboardFrame>
    );
  }

  if (!profile) {
    return (
      <DashboardFrame signedIn onSignOut={endSession}>
        <div className="mx-auto max-w-lg space-y-4">
          <Notice tone="info">
            We could not find an account for this sign-in. If you have just opened one, it can take a moment to appear.
          </Notice>
          <div className="flex gap-3">
            <button type="button" onClick={refreshProfile} className={buttonVariants.dark}>
              Refresh
            </button>
            <button type="button" onClick={() => navigate('/open-account')} className={buttonVariants.outline}>
              Open an account
            </button>
          </div>
        </div>
      </DashboardFrame>
    );
  }

  if (profile.status !== 'active') {
    return (
      <DashboardFrame signedIn profile={profile} onSignOut={endSession}>
        <AccountStatusScreen profile={profile} onRefresh={refreshProfile} />
      </DashboardFrame>
    );
  }

  return (
    <DashboardFrame signedIn profile={profile} onSignOut={endSession}>
      <div className="flex flex-col gap-8 lg:flex-row">
        <nav aria-label="Dashboard sections" className="lg:w-56 lg:shrink-0">
          <ul className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {TABS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <li key={key} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard?tab=${key}`)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-3 whitespace-nowrap rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                      active ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/15' : 'bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                    {label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0 flex-1">
          {activeTab === 'overview' && <AccountOverview profile={profile} />}
          {activeTab === 'transfer' && <TransferPanel />}
          {activeTab === 'withdraw' && <WithdrawPanel />}
          {activeTab === 'crypto' && <CryptoPanel />}
          {activeTab === 'cards' && <CardPanel profile={profile} />}
          {activeTab === 'loans' && <LoanPanel profile={profile} />}
          {activeTab === 'alerts' && <AlertsPanel userId={profile.id} />}
          {activeTab === 'profile' && <ProfilePanel profile={profile} />}
          {activeTab === 'settings' && <SettingsPanel profile={profile} />}
        </div>
      </div>
    </DashboardFrame>
  );
}

interface DashboardFrameProps {
  children: ReactNode;
  signedIn?: boolean;
  profile?: Profile;
  onSignOut?: () => Promise<void>;
}

function DashboardFrame({ children, signedIn = false, profile, onSignOut }: DashboardFrameProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader overHero={false} />
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-28 sm:px-6 lg:px-8">
        {signedIn && (
          <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-slate-500">Welcome back</p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{profile?.full_name ?? 'Your account'}</h1>
            </div>
            {onSignOut && (
              <button type="button" onClick={() => onSignOut().then(() => navigate('/'))} className={buttonVariants.ghost}>
                <LogOut className="h-4 w-4" aria-hidden />
                Sign out
              </button>
            )}
          </header>
        )}
        {children}
      </main>
    </div>
  );
}
