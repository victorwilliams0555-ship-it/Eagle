import { useState } from 'react';
import { Ban, Clock, Mail, Pause, RefreshCw, ShieldAlert } from 'lucide-react';
import { ACCOUNT_TYPES } from '@/lib/bankOptions';
import { formatDate } from '@/lib/locale';
import { Notice, buttonVariants } from '@/components/ui/primitives';
import { AlertsPanel } from '@/components/dashboard/AlertsPanel';
import type { Profile } from '@/types/bank';

interface AccountStatusScreenProps {
  profile: Profile;
  onRefresh: () => Promise<void>;
}

const STATUS_COPY: Record<Profile['status'], { title: string; body: string; tone: string; Icon: typeof Clock }> = {
  pending: {
    title: 'Your account is under review',
    body: 'Your dashboard, transfers, cards and loans unlock as soon as the bank activates your account. We will send your account details to your email when that happens.',
    tone: 'bg-amber-100 text-amber-700',
    Icon: Clock,
  },
  rejected: {
    title: 'Your application was not approved',
    body: 'Your dashboard is not available for this application. Please contact the bank for more information.',
    tone: 'bg-rose-100 text-rose-600',
    Icon: ShieldAlert,
  },
  suspended: {
    title: 'Your account is suspended',
    body: 'Transfers, withdrawals and card use are paused on this account. Please contact the bank to resolve this.',
    tone: 'bg-orange-100 text-orange-700',
    Icon: Pause,
  },
  blocked: {
    title: 'Your account has been blocked',
    body: 'This account cannot be used. Please contact the bank for more information.',
    tone: 'bg-slate-900 text-white',
    Icon: Ban,
  },
  active: {
    title: '',
    body: '',
    tone: '',
    Icon: Clock,
  },
};

export function AccountStatusScreen({ profile, onRefresh }: AccountStatusScreenProps) {
  const [checking, setChecking] = useState(false);
  const accountLabel = ACCOUNT_TYPES.find((type) => type.value === profile.account_type)?.label ?? 'Account';
  const copy = STATUS_COPY[profile.status];
  const { Icon } = copy;
  const canRecheck = profile.status === 'pending';
  const needsContact = profile.status !== 'pending';

  const handleRefresh = async () => {
    setChecking(true);
    await onRefresh();
    setChecking(false);
  };

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${copy.tone}`}>
            <Icon className="h-8 w-8" aria-hidden />
          </span>
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-slate-900">{copy.title}</h2>
            <p className="max-w-2xl leading-relaxed text-slate-600">{copy.body}</p>
          </div>
        </div>

        {profile.status_reason && (
          <div className="mt-6">
            <Notice tone="info">Reason from the bank: {profile.status_reason}</Notice>
          </div>
        )}

        <dl className="mt-8 grid gap-6 border-t border-slate-100 pt-8 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-slate-500">Applicant</dt>
            <dd className="font-semibold text-slate-900">{profile.full_name}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500">Account</dt>
            <dd className="font-semibold text-slate-900">
              {accountLabel} ({profile.currency})
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500">Submitted</dt>
            <dd className="font-semibold text-slate-900">{formatDate(profile.created_at)}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <Mail className="h-4 w-4 text-emerald-600" aria-hidden />
            Notifications go to {profile.email}
          </p>
          {canRecheck && (
            <button type="button" onClick={handleRefresh} disabled={checking} className={buttonVariants.dark}>
              <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} aria-hidden />
              Check status
            </button>
          )}
        </div>
        {needsContact && profile.status === 'rejected' && (
          <div className="mt-6">
            <Notice tone="info">Contact us at contact@eaglelfcu.online or +1 669 499 3732 to discuss your application.</Notice>
          </div>
        )}
      </section>

      {profile.status === 'pending' && <AlertsPanel userId={profile.id} />}
    </div>
  );
}
