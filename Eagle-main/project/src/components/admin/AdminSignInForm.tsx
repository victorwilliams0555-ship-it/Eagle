import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Landmark, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';
import { AdminPasswordResetForm } from '@/components/admin/AdminPasswordResetForm';

const ADMIN_EMAIL_DOMAIN = 'eagle-admin.com';

function classifySignInError(message: string): { reason: string; lockedOut: boolean; display: string } {
  const lower = message.toLowerCase();
  if (lower.includes('too many') || lower.includes('rate limit')) {
    return { reason: 'too_many_requests', lockedOut: true, display: 'Too many attempts. Please wait a moment and try again.' };
  }
  if (lower.includes('invalid login credentials')) {
    return { reason: 'invalid_credentials', lockedOut: false, display: 'The username or password you entered is not correct.' };
  }
  return { reason: 'other', lockedOut: false, display: 'We could not sign you in right now. Please try again.' };
}

async function logFailedSignIn(username: string, email: string, error: { reason: string; lockedOut: boolean }) {
  try {
    await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/log-failed-sign-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
      body: JSON.stringify({
        identifier: username,
        email,
        reason: error.reason,
        locked_out: error.lockedOut,
        user_agent: navigator.userAgent,
      }),
    });
  } catch {
    // silent — logging must not block the sign-in flow
  }
}

export function AdminSignInForm() {
  const [mode, setMode] = useState<'signin' | 'reset'>('signin');
  const [notice, setNotice] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const name = username.trim().toLowerCase();
    if (!name || !password) {
      setError('Enter your username and password.');
      return;
    }
    setSubmitting(true);
    const derivedEmail = `${name}@${ADMIN_EMAIL_DOMAIN}`;
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: derivedEmail,
      password,
    });
    setSubmitting(false);
    if (signInError) {
      const classified = classifySignInError(signInError.message);
      await logFailedSignIn(username, derivedEmail, classified);
      setError(classified.display);
    }
  };

  const finishReset = (message: string) => {
    setPassword('');
    setNotice(message);
    setMode('signin');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-16 text-white">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30">
            <Landmark className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="text-base font-bold tracking-tight">Eagle Federal Credit Union</p>
            <p className="text-xs uppercase tracking-widest text-emerald-400">Administration</p>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-8 text-slate-900 shadow-2xl sm:p-10">
          {mode === 'reset' ? (
            <AdminPasswordResetForm onBack={() => setMode('signin')} onDone={finishReset} />
          ) : (
            <>
              <div className="mb-8 space-y-2">
                <h1 className="text-2xl font-bold">Admin sign in</h1>
                <p className="text-sm text-slate-600">Enter your administrator username and password to open the control panel.</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <Field label="Username">
                  <input className={inputClass} value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
                </Field>
                <Field label="Password">
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className={`${inputClass} pr-12`}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>

                {notice && <Notice tone="success">{notice}</Notice>}
                {error && <Notice tone="error">{error}</Notice>}

                <button type="submit" disabled={submitting} className={`${buttonVariants.primary} w-full`}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                  {submitting ? 'Signing in...' : 'Sign in'}
                  {!submitting && <ArrowRight className="h-4 w-4" aria-hidden />}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setMode('reset');
                }}
                className="mt-6 w-full text-center text-sm font-semibold text-emerald-700 hover:text-emerald-600"
              >
                Forgot your password?
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
