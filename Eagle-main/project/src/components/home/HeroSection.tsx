import { useState, type MouseEvent } from 'react';
import { ArrowRight, Cpu, Globe2, ShieldCheck } from 'lucide-react';
import { navigate } from '@/lib/navigation';
import { buttonVariants } from '@/components/ui/primitives';

const HERO_IMAGE = 'https://images.pexels.com/photos/4411720/pexels-photo-4411720.jpeg?auto=compress&cs=tinysrgb&h=650&w=940';

export function HeroSection() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMove = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: py * -14, y: px * 18 });
  };

  return (
    <section className="relative min-h-[100svh] overflow-hidden bg-slate-950 text-white">
      <img src={HERO_IMAGE} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" aria-hidden />
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-950/85 to-emerald-950/70" aria-hidden />
      <div className="absolute -left-40 top-1/3 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl" aria-hidden />

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-5 pb-24 pt-32 sm:px-8 lg:grid-cols-2 lg:pt-40">
        <div className="animate-fade-up space-y-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-emerald-300">
            <Globe2 className="h-3.5 w-3.5" aria-hidden />
            Banking in every currency
          </span>
          <h1 className="text-4xl font-bold leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl">
            Money that moves <span className="text-emerald-400">as fast as the world.</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-slate-300">
            Open a premium account in minutes, order cards and loans online, swap crypto at live market prices, and manage everything from one secure dashboard.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => navigate('/open-account')} className={`${buttonVariants.primary} px-6 py-4 text-base`}>
              Open an account
              <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => navigate('/sign-in')}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/5 px-6 py-4 text-base font-semibold text-white backdrop-blur transition hover:bg-white/15"
            >
              Customer sign in
            </button>
          </div>
          <div className="grid max-w-lg grid-cols-3 gap-6 pt-4 text-sm">
            <div className="space-y-1">
              <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden />
              <p className="font-semibold text-white">Verified ID</p>
              <p className="text-slate-400">Every account reviewed</p>
            </div>
            <div className="space-y-1">
              <Globe2 className="h-5 w-5 text-emerald-400" aria-hidden />
              <p className="font-semibold text-white">Global</p>
              <p className="text-slate-400">Offices in 3 continents</p>
            </div>
            <div className="space-y-1">
              <Cpu className="h-5 w-5 text-emerald-400" aria-hidden />
              <p className="font-semibold text-white">Live markets</p>
              <p className="text-slate-400">Real-time crypto prices</p>
            </div>
          </div>
        </div>

        <div className="flex justify-center" style={{ perspective: '1400px' }}>
          <div
            onMouseMove={handleMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
            className="relative h-72 w-full max-w-md transition-transform duration-300 ease-out sm:h-80"
            style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transformStyle: 'preserve-3d' }}
          >
            <div className="absolute inset-0 animate-float rounded-3xl bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 p-7 shadow-2xl shadow-amber-900/50 [transform:translateZ(60px)]">
              <div className="flex h-full flex-col justify-between text-slate-900">
                <div className="flex items-start justify-between">
                  <div className="flex h-9 w-12 items-center justify-center rounded-md bg-gradient-to-br from-amber-100 to-amber-300 shadow-inner">
                    <div className="grid h-5 w-7 grid-cols-3 gap-px rounded-sm bg-amber-600/60 p-px">
                      {Array.from({ length: 6 }).map((_, index) => (
                        <span key={index} className="bg-amber-200/80" />
                      ))}
                    </div>
                  </div>
                  <span className="max-w-[60%] text-right text-[10px] font-bold uppercase tracking-[0.2em] text-amber-950/80">Eagle Federal Credit Union</span>
                </div>
                <div className="space-y-4">
                  <p className="font-mono text-xl tracking-[0.25em] text-amber-950 sm:text-2xl">4721 **** **** 9034</p>
                  <div className="flex items-end justify-between text-amber-950">
                    <div>
                      <p className="text-[10px] uppercase tracking-widest opacity-70">Card holder</p>
                      <p className="text-sm font-semibold">Your Name Here</p>
                    </div>
                    <p className="text-lg font-bold italic">VISA</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-6 -left-6 w-56 rounded-2xl border border-white/15 bg-slate-900/90 p-5 shadow-xl backdrop-blur [transform:translateZ(100px)]">
              <p className="text-xs font-medium text-slate-400">Available to spend</p>
              <p className="mt-1 text-2xl font-bold text-white">$48,250.00</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-700">
                <div className="h-full w-3/4 rounded-full bg-emerald-400" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
