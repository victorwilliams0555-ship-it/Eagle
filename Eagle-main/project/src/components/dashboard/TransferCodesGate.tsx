import { useState, type FormEvent } from 'react';
import { CheckCircle2, Circle, Loader2, LockKeyhole } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';

export interface CodeSection {
  slot: number;
  code_name: string;
  verified_at: string | null;
}

export function TransferCodesGate({ sections, onVerified }: { sections: CodeSection[]; onVerified: () => void }) {
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const next = sections.find((section) => section.verified_at === null);
  const completed = sections.filter((section) => section.verified_at !== null).length;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!next) return;
    if (!value.trim()) {
      setError('Enter the code for this section.');
      return;
    }
    setSubmitting(true);
    const { error: rpcError } = await supabase.rpc('verify_custom_code', { p_slot: next.slot, p_value: value.trim() });
    setSubmitting(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setValue('');
    onVerified();
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <section className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-emerald-400">
            <LockKeyhole className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Verify your transfer codes</h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter your four security codes in order to unlock transfers. {completed} of {sections.length} complete.
            </p>
          </div>
        </div>

        <ol className="space-y-3">
          {sections.map((section) => {
            const done = section.verified_at !== null;
            const current = next?.slot === section.slot;
            return (
              <li
                key={section.slot}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${
                  done ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : current ? 'border-slate-900 text-slate-900' : 'border-slate-200 text-slate-500'
                }`}
              >
                {done ? <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden /> : <Circle className="h-5 w-5 text-slate-400" aria-hidden />}
                <span className="font-semibold">
                  Section {section.slot}: {section.code_name}
                </span>
                <span className="ml-auto text-xs font-medium">{done ? 'Verified' : current ? 'Next' : 'Locked'}</span>
              </li>
            );
          })}
        </ol>

        {next && (
          <form onSubmit={handleSubmit} className="space-y-5 border-t border-slate-100 pt-6">
            <Field label={`Enter your code for: ${next.code_name}`}>
              <input
                className={`${inputClass} font-mono`}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            <button type="submit" disabled={submitting} className={`${buttonVariants.primary} w-full sm:w-auto`}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {submitting ? 'Checking...' : `Verify section ${next.slot}`}
            </button>
          </form>
        )}
      </section>

      <aside className="rounded-3xl bg-slate-900 p-6 text-slate-200 sm:p-8">
        <p className="text-sm font-semibold text-white">Why this step?</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Your transfer codes protect your money. They are set by the bank and must be entered in order. Once all four are verified, transfers unlock for this account.
        </p>
      </aside>
    </div>
  );
}
