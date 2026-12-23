import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, RotateCcw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { readFunctionError } from '@/lib/functionErrors';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';

const FALLBACK_ERROR = 'We could not reset your password right now. Please try again.';

export function AdminPasswordResetForm({ onBack, onDone }: { onBack: () => void; onDone: (message: string) => void }) {
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!username.trim() || !code.trim()) {
      setError('Enter your username and recovery code.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Your new password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }

    setSubmitting(true);
    const { data, error: invokeError } = await supabase.functions.invoke('admin-password-reset', {
      body: { username: username.trim(), code: code.trim(), newPassword },
    });
    setSubmitting(false);

    if (invokeError) {
      setError(await readFunctionError(invokeError, FALLBACK_ERROR));
      return;
    }
    if (!data?.ok) {
      setError(FALLBACK_ERROR);
      return;
    }
    onDone('Your password has been updated. Sign in with your new password.');
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">Reset password</h1>
        <p className="text-sm text-slate-600">
          Enter the recovery code you saved from the admin panel, then choose a new password.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <Field label="Username">
          <input className={inputClass} value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label="Recovery code">
          <input
            className={`${inputClass} font-mono tracking-widest uppercase`}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX-XXXX"
          />
        </Field>
        <Field label="New password">
          <input type="password" className={inputClass} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password">
          <input type="password" className={inputClass} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" />
        </Field>

        {error && <Notice tone="error">{error}</Notice>}

        <button type="submit" disabled={submitting} className={`${buttonVariants.primary} w-full`}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RotateCcw className="h-4 w-4" aria-hidden />}
          {submitting ? 'Updating password...' : 'Update password'}
        </button>
      </form>

      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-600">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to sign in
      </button>
    </div>
  );
}
