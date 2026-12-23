import { useState } from 'react';
import { Check, FileText, Loader2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { ACCOUNT_TYPES } from '@/lib/bankOptions';
import { formatDate } from '@/lib/locale';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';
import type { Profile } from '@/types/bank';

const ID_BUCKET = 'id-documents';

export function PendingAccountsPanel({ onChanged }: { onChanged: () => void }) {
  const pending = useAsyncData(async () => {
    const result = await supabase.from('profiles').select('*').eq('status', 'pending').order('created_at', { ascending: true });
    return (unwrap(result) ?? []) as Profile[];
  }, []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const decide = async (profile: Profile, status: 'active' | 'rejected') => {
    setBusyId(profile.id);
    setActionError(null);
    const { error } = await supabase.rpc('admin_set_account_status', { p_user_id: profile.id, p_status: status });
    setBusyId(null);
    if (error) {
      setActionError(`We could not ${status === 'active' ? 'approve' : 'reject'} ${profile.full_name}. Please try again.`);
      return;
    }
    pending.reload();
    onChanged();
  };

  if (pending.loading) return <Spinner label="Loading pending accounts" />;
  if (pending.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not load pending accounts: {pending.error}</Notice>
        <button type="button" onClick={pending.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const profiles = pending.data ?? [];

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Pending account applications</h2>
        <p className="text-sm text-slate-500">Review the identity document, then approve or reject each applicant.</p>
      </div>
      {actionError && <Notice tone="error">{actionError}</Notice>}
      {profiles.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
          No accounts are waiting for review.
        </p>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {profiles.map((profile) => {
            const accountLabel = ACCOUNT_TYPES.find((type) => type.value === profile.account_type)?.label ?? profile.account_type;
            const busy = busyId === profile.id;
            return (
              <li key={profile.id} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-lg font-bold text-slate-900">{profile.full_name}</p>
                    <p className="text-sm text-slate-500">{profile.email}</p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">{accountLabel}</span>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  <Detail label="Currency" value={profile.currency} />
                  <Detail label="Date of birth" value={formatDate(profile.date_of_birth)} />
                  <Detail label="Nationality" value={profile.nationality} />
                  <Detail label="Occupation" value={profile.occupation} />
                  <Detail label="Phone" value={profile.phone ?? 'Not provided'} />
                  <Detail label="Gender" value={profile.gender} />
                  <div className="col-span-2">
                    <Detail label="Address" value={`${profile.address}, ${profile.city}, ${profile.state}`} />
                  </div>
                </dl>
                <IdDocumentLink path={profile.id_document_path} />
                <div className="flex gap-3 border-t border-slate-100 pt-5">
                  <button type="button" disabled={busy} onClick={() => decide(profile, 'active')} className={`${buttonVariants.primary} flex-1`}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                    Approve
                  </button>
                  <button type="button" disabled={busy} onClick={() => decide(profile, 'rejected')} className={`${buttonVariants.outline} flex-1`}>
                    <X className="h-4 w-4" aria-hidden />
                    Reject
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium capitalize text-slate-900">{value}</dd>
    </div>
  );
}

function IdDocumentLink({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    const { data, error: signError } = await supabase.storage.from(ID_BUCKET).createSignedUrl(path, 300);
    setLoading(false);
    if (signError || !data?.signedUrl) {
      setError('The ID document could not be opened.');
      return;
    }
    setUrl(data.signedUrl);
  };

  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-200"
      >
        <FileText className="h-4 w-4" aria-hidden />
        Open ID document
      </a>
    );
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={load} disabled={loading} className={buttonVariants.ghost}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />}
        Load ID document
      </button>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
