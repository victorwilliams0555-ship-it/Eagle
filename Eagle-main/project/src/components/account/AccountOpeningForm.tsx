import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { navigate } from '@/lib/navigation';
import {
  ID_MIME_EXTENSIONS,
  OPENING_STEP_TITLES,
  emptyOpeningValues,
  friendlyAuthError,
  validateOpeningStep,
  type OpeningErrors,
  type OpeningValues,
} from '@/lib/accountOpening';
import { AccessStep, AccountStep, PersonalStep } from '@/components/account/OpeningStepFields';
import { Notice, buttonVariants } from '@/components/ui/primitives';

const DEFAULT_CURRENCY = 'USD';

export function AccountOpeningForm() {
  const { refreshProfile } = useAuth();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<OpeningValues>(() => emptyOpeningValues(DEFAULT_CURRENCY));
  const [errors, setErrors] = useState<OpeningErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const onChange = <K extends keyof OpeningValues>(key: K, value: OpeningValues[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const goNext = (event?: FormEvent) => {
    event?.preventDefault();
    const stepErrors = validateOpeningStep(values, step);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;
    setStep((current) => current + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitApplication = async (event: FormEvent) => {
    event.preventDefault();
    if (step < OPENING_STEP_TITLES.length - 1) {
      goNext();
      return;
    }

    for (let index = 0; index < OPENING_STEP_TITLES.length; index += 1) {
      const stepErrors = validateOpeningStep(values, index);
      if (Object.keys(stepErrors).length > 0) {
        setErrors(stepErrors);
        setStep(index);
        return;
      }
    }

    const idFile = values.idFile;
    if (!idFile) return;

    setSubmitting(true);
    setFormError(null);
    try {
      const email = values.email.trim();
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password: values.password,
      });
      if (signUpError) throw new Error(friendlyAuthError(signUpError.message));

      const userId = signUpData.user?.id;
      if (!userId || !signUpData.session) {
        throw new Error('We could not start your session. Please sign in with your new password to continue.');
      }

      const extension = ID_MIME_EXTENSIONS[idFile.type];
      const documentPath = `${userId}/${Date.now()}-identity.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from('id-documents')
        .upload(documentPath, idFile, { contentType: idFile.type, upsert: false });
      if (uploadError) throw new Error('We could not upload your ID document. Please try again.');

      const { error: profileError } = await supabase.from('profiles').insert({
        id: userId,
        email,
        full_name: values.fullName.trim(),
        gender: values.gender,
        date_of_birth: values.dateOfBirth,
        occupation: values.occupation.trim(),
        nationality: values.nationality,
        address: values.address.trim(),
        city: values.city.trim(),
        state: values.state.trim(),
        phone: values.phone.trim() || null,
        account_type: values.accountType,
        currency: values.currency,
        id_document_path: documentPath,
      });
      if (profileError) throw new Error('We could not save your application. Please try again or contact the bank.');

      await refreshProfile();
      setSubmittedEmail(email);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedEmail) {
    return (
      <div className="animate-fade-up space-y-6 rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-xl shadow-emerald-500/10 sm:p-12">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-9 w-9" aria-hidden />
        </span>
        <div className="space-y-3">
          <h2 className="text-2xl font-bold text-slate-900">Application received</h2>
          <p className="mx-auto max-w-md text-slate-600">
            Thank you. Your application is under review. Your account details will be sent to <span className="font-semibold text-slate-900">{submittedEmail}</span> once your account is active.
          </p>
        </div>
        <p className="text-sm text-slate-500">Your dashboard unlocks after the bank approves your account.</p>
        <button type="button" onClick={() => navigate('/dashboard')} className={`${buttonVariants.primary} w-full sm:w-auto`}>
          Go to my dashboard
        </button>
      </div>
    );
  }

  const isLastStep = step === OPENING_STEP_TITLES.length - 1;
  const stepProps = { values, errors, onChange };

  return (
    <form onSubmit={submitApplication} className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-10">
      <ol className="grid grid-cols-3 gap-2" aria-label="Application progress">
        {OPENING_STEP_TITLES.map((title, index) => (
          <li key={title} className="space-y-2">
            <div className={`h-1.5 rounded-full transition-colors duration-300 ${index <= step ? 'bg-emerald-500' : 'bg-slate-200'}`} />
            <p className={`text-xs font-semibold sm:text-sm ${index === step ? 'text-slate-900' : 'text-slate-500'}`}>
              {index + 1}. {title}
            </p>
          </li>
        ))}
      </ol>

      <div key={step} className="animate-fade-up">
        {step === 0 && <AccountStep {...stepProps} />}
        {step === 1 && <PersonalStep {...stepProps} />}
        {step === 2 && <AccessStep {...stepProps} />}
      </div>

      {formError && <Notice tone="error">{formError}</Notice>}

      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-6 sm:flex-row sm:justify-between">
        {step > 0 ? (
          <button type="button" onClick={() => setStep((current) => current - 1)} className={buttonVariants.ghost} disabled={submitting}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back
          </button>
        ) : (
          <span />
        )}
        {isLastStep ? (
          <button type="submit" className={buttonVariants.primary} disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {submitting ? 'Submitting application...' : 'Submit application'}
          </button>
        ) : (
          <button type="button" onClick={() => goNext()} className={buttonVariants.dark}>
            Continue
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </form>
  );
}
