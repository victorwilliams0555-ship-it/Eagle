import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Quote } from 'lucide-react';

const TESTIMONIALS = [
  {
    name: 'Amara Okafor',
    role: 'Export business owner, Lagos',
    quote: 'I pay suppliers in four currencies from one dashboard. The swap rates are transparent and the team answered my questions within minutes.',
    photo: 'https://images.pexels.com/photos/7752818/pexels-photo-7752818.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    name: 'Daniel Carter',
    role: 'Architect, New Orleans',
    quote: 'Opening the account took one afternoon. Every transfer and card payment sends me an alert, so I always know where my money is.',
    photo: 'https://images.pexels.com/photos/7752822/pexels-photo-7752822.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    name: 'Lukas Meyer',
    role: 'Software engineer, Frankfurt',
    quote: 'The Platinum card approval came through in two days, and the loan process was clear from start to finish. Easily the smoothest bank I have used.',
    photo: 'https://images.pexels.com/photos/14950779/pexels-photo-14950779.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    name: 'Oliver Bennett',
    role: 'Financial analyst, London',
    quote: 'The crypto price ticker and quotes are exactly what I check every morning. The premium account gives me a concierge line that actually picks up.',
    photo: 'https://images.pexels.com/photos/35681211/pexels-photo-35681211.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
];

export function Testimonials() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % TESTIMONIALS.length), 6000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const testimonial = TESTIMONIALS[index];
  const step = (delta: number) => setIndex((current) => (current + delta + TESTIMONIALS.length) % TESTIMONIALS.length);

  return (
    <section id="stories" className="scroll-mt-24 bg-white py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-sm font-semibold uppercase tracking-widest text-emerald-600">Customer stories</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Trusted by people on every continent</h2>
        </div>

        <div
          className="relative mx-auto mt-14 max-w-4xl"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div key={testimonial.name} className="animate-fade-up grid items-center gap-8 rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-8 shadow-xl shadow-slate-200/60 sm:grid-cols-[auto_1fr] sm:p-12">
            <img src={testimonial.photo} alt={testimonial.name} className="h-28 w-28 rounded-2xl object-cover shadow-lg" />
            <div className="space-y-5">
              <Quote className="h-8 w-8 text-emerald-500" aria-hidden />
              <p className="text-lg leading-relaxed text-slate-700 sm:text-xl">"{testimonial.quote}"</p>
              <div>
                <p className="font-bold text-slate-900">{testimonial.name}</p>
                <p className="text-sm text-slate-500">{testimonial.role}</p>
              </div>
            </div>
          </div>

          <div className="mt-8 flex items-center justify-center gap-6">
            <button type="button" onClick={() => step(-1)} className="rounded-full border border-slate-300 bg-white p-2.5 text-slate-700 transition hover:border-emerald-400 hover:text-emerald-600" aria-label="Previous story">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="flex gap-2">
              {TESTIMONIALS.map((item, dotIndex) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setIndex(dotIndex)}
                  aria-label={`Show story ${dotIndex + 1}`}
                  className={`h-2.5 rounded-full transition-all duration-300 ${dotIndex === index ? 'w-8 bg-emerald-500' : 'w-2.5 bg-slate-300 hover:bg-slate-400'}`}
                />
              ))}
            </div>
            <button type="button" onClick={() => step(1)} className="rounded-full border border-slate-300 bg-white p-2.5 text-slate-700 transition hover:border-emerald-400 hover:text-emerald-600" aria-label="Next story">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
