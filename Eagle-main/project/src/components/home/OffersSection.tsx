import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { navigate } from '@/lib/navigation';
import { CARD_TIER_OPTIONS, LOAN_OPTIONS } from '@/lib/bankOptions';
import { formatMoney } from '@/lib/locale';
import type { CardTier } from '@/types/bank';

const CARD_THEMES: Record<CardTier, string> = {
  classic: 'from-slate-600 via-slate-700 to-slate-900 text-white',
  gold: 'from-amber-200 via-amber-400 to-amber-600 text-amber-950',
  platinum: 'from-zinc-200 via-slate-300 to-zinc-400 text-slate-900',
  black: 'from-zinc-700 via-zinc-900 to-black text-amber-200',
};

const LOAN_ICONS: Record<string, string> = {
  personal: 'Personal',
  home: 'Home',
  auto: 'Auto',
  business: 'Business',
  education: 'Education',
};

type Tab = 'cards' | 'loans';

export function OffersSection() {
  const [tab, setTab] = useState<Tab>('cards');

  return (
    <section id="offers" className="scroll-mt-24 bg-slate-950 py-24 text-white">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-4">
            <span className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Cards and loans</span>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Choose the card or loan that fits your life</h2>
            <p className="text-lg text-slate-400">Apply online in minutes. Every request is reviewed by our team and you are notified of the decision.</p>
          </div>
          <div className="inline-flex rounded-full border border-slate-700 bg-slate-900 p-1">
            {(['cards', 'loans'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={`rounded-full px-6 py-2.5 text-sm font-semibold transition ${tab === value ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}
              >
                {value === 'cards' ? 'Credit cards' : 'Loans'}
              </button>
            ))}
          </div>
        </div>

        {tab === 'cards' ? (
          <div className="mt-14 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {CARD_TIER_OPTIONS.map((card) => (
              <article key={card.value} className="group flex flex-col gap-6 rounded-3xl border border-slate-800 bg-slate-900 p-6 transition duration-300 hover:-translate-y-1 hover:border-emerald-500/50 hover:shadow-2xl hover:shadow-emerald-500/10">
                <div className={`relative aspect-[1.6/1] rounded-2xl bg-gradient-to-br p-5 shadow-xl transition duration-500 group-hover:rotate-1 ${CARD_THEMES[card.value]}`}>
                  <div className="flex h-full flex-col justify-between">
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-70">Eagle Federal Credit Union</span>
                      <span className="text-xs font-bold uppercase tracking-[0.25em] opacity-80">{card.label}</span>
                    </div>
                    <span className="font-mono text-sm tracking-[0.2em] opacity-90">**** **** **** 0000</span>
                  </div>
                </div>
                <div className="flex flex-1 flex-col gap-4">
                  <div>
                    <h3 className="text-xl font-bold">{card.label} card</h3>
                    <p className="text-sm text-slate-400">Credit limit {card.limit}</p>
                  </div>
                  <ul className="space-y-2 text-sm text-slate-300">
                    {card.perks.map((perk) => (
                      <li key={perk} className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-emerald-400" aria-hidden />
                        {perk}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard?tab=cards&tier=${card.value}`)}
                    className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-emerald-400"
                  >
                    Apply for {card.label}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-14 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {LOAN_OPTIONS.map((loan) => (
              <article key={loan.value} className="flex flex-col gap-5 rounded-3xl border border-slate-800 bg-slate-900 p-7 transition duration-300 hover:-translate-y-1 hover:border-emerald-500/50">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-300">{LOAN_ICONS[loan.value]}</span>
                  <span className="text-sm font-semibold text-emerald-400">{loan.rate}</span>
                </div>
                <div>
                  <h3 className="text-2xl font-bold">{loan.label}</h3>
                  <p className="mt-2 text-sm text-slate-400">Borrow up to {formatMoney(loan.maxAmount, 'USD')} with flexible terms from 6 to 360 months.</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/dashboard?tab=loans&type=${loan.value}`)}
                  className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 px-4 py-3 text-sm font-semibold text-white transition hover:border-emerald-400 hover:bg-emerald-500 hover:text-slate-950"
                >
                  Apply now
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
