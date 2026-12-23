import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Field, Modal, Notice, Spinner, buttonVariants, inputClass } from '@/components/ui/primitives';
import type { Profile } from '@/types/bank';

const SECTION_NUMBERS = [1, 2, 3, 4];
const DEFAULT_NAMES = ['Security code 1', 'Security code 2', 'Security code 3', 'Security code 4'];

interface SectionDraft {
  name: string;
  value: string;
}

interface StoredSection {
  slot: number;
  code_name: string;
  code_value: string;
}

function isStoredSection(item: unknown): item is StoredSection {
  if (typeof item !== 'object' || item === null) return false;
  const row = item as Record<string, unknown>;
  return typeof row.slot === 'number' && typeof row.code_name === 'string' && typeof row.code_value === 'string';
}

export function CustomCodesModal({
  customer,
  onClose,
  onDone,
}: {
  customer: Profile;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [drafts, setDrafts] = useState<SectionDraft[]>(DEFAULT_NAMES.map((name) => ({ name, value: '' })));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error: rpcError } = await supabase.rpc('admin_get_custom_codes', { p_user_id: customer.id });
      if (cancelled) return;
      if (rpcError) {
        setLoadError(rpcError.message);
      } else if (Array.isArray(data)) {
        const stored = data.filter(isStoredSection);
        setDrafts(
          SECTION_NUMBERS.map((slot, index) => {
            const row = stored.find((item) => item.slot === slot);
            return row ? { name: row.code_name, value: row.code_value } : { name: DEFAULT_NAMES[index], value: '' };
          }),
        );
      } else {
        setLoadError('The transfer codes could not be read. Please try again.');
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [customer.id]);

  const updateDraft = (index: number, field: keyof SectionDraft, value: string) => {
    setDrafts((current) => current.map((draft, i) => (i === index ? { ...draft, [field]: value } : draft)));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (drafts.some((draft) => !draft.name.trim() || !draft.value.trim())) {
      setError('Every section needs a name and a code.');
      return;
    }
    setSubmitting(true);
    const payload = drafts.map((draft, index) => ({
      slot: index + 1,
      name: draft.name.trim(),
      value: draft.value.trim(),
    }));
    const { error: rpcError } = await supabase.rpc('admin_set_custom_codes', { p_user_id: customer.id, p_codes: payload });
    setSubmitting(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    onDone(`Transfer codes saved for ${customer.full_name}. They must be entered in order before sending money.`);
  };

  return (
    <Modal title="Transfer codes" onClose={onClose}>
      {loading ? (
        <Spinner label="Loading codes" />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <p className="text-sm leading-relaxed text-slate-600">
            Set four named codes for {customer.full_name}. The customer must enter them in order, section 1 first, before any transfer can be sent.
          </p>

          {loadError && <Notice tone="error">{loadError}</Notice>}

          <div className="space-y-4">
            {drafts.map((draft, index) => (
              <div key={SECTION_NUMBERS[index]} className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
                <div className="sm:col-span-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden />
                  Section {SECTION_NUMBERS[index]}
                </div>
                <Field label="Name">
                  <input
                    className={inputClass}
                    maxLength={60}
                    value={draft.name}
                    onChange={(event) => updateDraft(index, 'name', event.target.value)}
                    placeholder="e.g. Mother's maiden name"
                  />
                </Field>
                <Field label="Code">
                  <input
                    className={`${inputClass} font-mono`}
                    maxLength={64}
                    value={draft.value}
                    onChange={(event) => updateDraft(index, 'value', event.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Letters or numbers"
                  />
                </Field>
              </div>
            ))}
          </div>

          {error && <Notice tone="error">{error}</Notice>}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className={buttonVariants.outline}>
              Cancel
            </button>
            <button type="submit" disabled={submitting || loadError !== null} className={buttonVariants.dark}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {submitting ? 'Saving...' : 'Save transfer codes'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
