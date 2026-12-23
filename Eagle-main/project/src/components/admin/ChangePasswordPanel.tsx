import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';

export function ChangePasswordPanel() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError('Enter your current password to confirm the change.');
      return;
    }
    if (newPassword.length < 8) {
      setError('The new password must be at least 8 characters long.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('The new password must be different from your current one.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new password and confirmation do not match.');
      return;
    }

    setSubmitting(true);

    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: (await supabase.auth.getUser()).data.user?.email ?? '',
      password: currentPassword,
    });

    if (verifyError) {
      setSubmitting(false);
      setError('Your current password is not correct.');
      return;
    }

    const { error: rpcError } = await supabase.rpc('admin_change_password', { p_new_password: newPassword });
    setSubmitting(false);

    if (rpcError) {
      setError(rpcError.message.includes('Admin access') ? 'Admin access required.' : 'The password could not be changed. Please try again.');
      return;
    }

    setSuccess('Your administrator password has been changed. Use the new password next time you sign in.');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  return (
    <section className="mx-auto max-w-lg space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
          <KeyRound className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Change password</h2>
          <p className="text-sm text-slate-500">Update your administrator password at any time.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Field label="Current password">
          <PasswordInput value={currentPassword} onChange={setCurrentPassword} show={showCurrent} onToggle={() => setShowCurrent((v) => !v)} />
        </Field>
        <Field label="New password" hint="At least 8 characters.">
          <PasswordInput value={newPassword} onChange={setNewPassword} show={showNew} onToggle={() => setShowNew((v) => !v)} />
        </Field>
        <Field label="Confirm new password">
          <PasswordInput value={confirmPassword} onChange={setConfirmPassword} show={showNew} onToggle={() => setShowNew((v) => !v)} />
        </Field>

        {error && <Notice tone="error">{error}</Notice>}
        {success && (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
            <p className="text-sm font-medium text-emerald-800">{success}</p>
          </div>
        )}

        <button type="submit" disabled={submitting} className={`${buttonVariants.dark} w-full`}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {submitting ? 'Changing password...' : 'Change password'}
        </button>
      </form>
    </section>
  );
}

function PasswordInput({ value, onChange, show, onToggle }: { value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void }) {
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        className={`${inputClass} pr-12`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="current-password"
      />
      <button
        type="button"
        onClick={onToggle}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
