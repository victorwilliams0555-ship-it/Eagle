import { useEffect } from 'react';
import { navigate } from '@/lib/navigation';
import { ACCOUNT_TYPES } from '@/lib/bankOptions';
import { buttonVariants } from '@/components/ui/primitives';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';
import { HeroSection } from '@/components/home/HeroSection';
import { CryptoTicker } from '@/components/home/CryptoTicker';
import { SwapWidget } from '@/components/home/SwapWidget';
import { OffersSection } from '@/components/home/OffersSection';
import { Testimonials } from '@/components/home/Testimonials';
import { Check } from 'lucide-react';

export function HomePage() {
  useEffect(() => {
    document.title = 'Eagle FCU | Global banking, cards, loans and crypto';
  }, []);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <SiteHeader overHero />
      <HeroSection />
      <CryptoTicker />
      <SwapWidget />
      <OffersSection />

      <section id="accounts" className="scroll-mt-24 bg-white py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-sm font-semibold uppercase tracking-widest text-emerald-600">Accounts</span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">An account for every stage of life</h2>
          </div>
          <div className="mt-14 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {ACCOUNT_TYPES.map((account) => {
              const premium = account.value === 'premium';
              return (
                <article
                  key={account.value}
                  className={`flex flex-col gap-5 rounded-3xl p-7 transition duration-300 hover:-translate-y-1 hover:shadow-2xl ${
                    premium
                      ? 'bg-gradient-to-b from-slate-900 to-slate-950 text-white ring-1 ring-amber-400/50 shadow-xl shadow-amber-900/20'
                      : 'border border-slate-200 bg-white text-slate-900 shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold">{account.label}</h3>
                    {premium && <span className="rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-950">Premium</span>}
                  </div>
                  <p className={`text-sm leading-relaxed ${premium ? 'text-slate-300' : 'text-slate-600'}`}>{account.blurb}</p>
                  <ul className={`space-y-2.5 text-sm ${premium ? 'text-slate-200' : 'text-slate-700'}`}>
                    {account.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2">
                        <Check className={`mt-0.5 h-4 w-4 shrink-0 ${premium ? 'text-amber-300' : 'text-emerald-500'}`} aria-hidden />
                        {perk}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => navigate('/open-account')}
                    className={`${premium ? buttonVariants.primary : buttonVariants.dark} mt-auto w-full`}
                  >
                    Open this account
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <Testimonials />
      <SiteFooter />
    </div>
  );
}
