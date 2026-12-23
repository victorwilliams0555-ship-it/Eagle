import { useState } from 'react';
import { Check, Copy, KeyRound, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/locale';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { Notice, Spinner, buttonVariants } from '@/components/ui/primitives';

export function RecoveryCodePanel() {
  const status = useAsyncData(async () => {
    const result = await supabase.rpc('admin_recovery_code_status');
    return (unwrap(result) ?? null) as string | null;
  }, []);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    setGenerating(true);
    setActionError(null);
    setCopied(false);
    const { data, error } = await supabase.rpc('admin_generate_recovery_code');
    setGenerating(false);
    if (error || typeof data !== 'string') {
      setActionError('We could not create a recovery code. Please try again.');
      return;
    }
    setNewCode(data);
    status.reload();
  };

  const copyCode = async () => {
    if (!newCode) return;
    await navigator.clipboard.writeText(newCode);
    setCopied(true);
  };

  if (status.loading) return <Spinner label="Loading recovery code" />;
  if (status.error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">We could not load your recovery code status: {status.error}</Notice>
        <button type="button" onClick={status.reload} className={buttonVariants.outline}>
          Try again
        </button>
      </div>
    );
  }

  const createdAt = status.data;

  return (
    <section className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Password recovery code</h2>
        <p className="text-sm text-slate-500">
          If you forget your admin password, enter this code on the sign-in screen to choose a new one. No email is needed.
        </p>
      </div>

      <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            {createdAt ? <ShieldCheck className="h-5 w-5" aria-hidden /> : <KeyRound className="h-5 w-5" aria-hidden />}
          </span>
          <div>
            <p className="font-semibold text-slate-900">{createdAt ? 'A recovery code is active' : 'No recovery code yet'}</p>
            <p className="text-sm text-slate-500">
              {createdAt
                ? `Created ${formatDateTime(createdAt)}. It can be used once, and locks after 5 wrong attempts.`
                : 'Create a code and store it somewhere safe, such as a password manager.'}
            </p>
          </div>
        </div>

        {newCode && (
          <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-sm font-semibold text-amber-900">Copy this code now. It will not be shown again.</p>
            <p className="select-all rounded-xl bg-white px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.2em] text-slate-900">
              {newCode}
            </p>
            <button type="button" onClick={copyCode} className={buttonVariants.outline}>
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? 'Copied' : 'Copy code'}
            </button>
          </div>
        )}

        {actionError && <Notice tone="error">{actionError}</Notice>}

        <div className="space-y-3 border-t border-slate-100 pt-5">
          {createdAt && (
            <p className="text-xs text-slate-500">Creating a new code replaces the current one immediately.</p>
          )}
          <button type="button" onClick={generate} disabled={generating} className={buttonVariants.primary}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />}
            {createdAt ? 'Generate a new code' : 'Create recovery code'}
          </button>
        </div>
      </div>
    </section>
  );
}
