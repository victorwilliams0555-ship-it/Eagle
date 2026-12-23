import { useEffect } from 'react';
import { BadgeCheck, Bell, FileCheck2, Landmark } from 'lucide-react';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';
import { AccountOpeningForm } from '@/components/account/AccountOpeningForm';

const STEPS = [
  { icon: FileCheck2, title: 'Submit your details', text: 'Complete the application and upload your passport or ID.' },
  { icon: BadgeCheck, title: 'We verify your identity', text: 'Our compliance team reviews every application.' },
  { icon: Bell, title: 'Receive your account details', text: 'Your account number and access are sent to your email once active.' },
];

export function OpenAccountPage() {
  useEffect(() => {
    document.title = 'Open an account | Eagle FCU';
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <SiteHeader overHero={false} />
      <main className="mx-auto grid max-w-7xl gap-12 px-5 pb-24 pt-32 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:items-start">
        <aside className="space-y-8 lg:sticky lg:top-32">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-emerald-600">
              <Landmark className="h-4 w-4" aria-hidden />
              Open an account
            </span>
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Open your account in about ten minutes.</h1>
            <p className="text-lg leading-relaxed text-slate-600">
              Your dashboard, cards, transfers and loans unlock as soon as the bank activates your account.
            </p>
          </div>
          <ol className="space-y-5">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
                  <step.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold text-slate-900">
                    {index + 1}. {step.title}
                  </p>
                  <p className="text-sm text-slate-600">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>

        <AccountOpeningForm />
      </main>
      <SiteFooter />
    </div>
  );
}
