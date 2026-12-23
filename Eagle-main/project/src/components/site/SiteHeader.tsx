import { useEffect, useState } from 'react';
import { Landmark, Menu, X } from 'lucide-react';
import { navigate, scrollToSection } from '@/lib/navigation';
import { useAuth } from '@/lib/auth';
import { buttonVariants } from '@/components/ui/primitives';

const NAV_LINKS = [
  { id: 'swap', label: 'Crypto swap' },
  { id: 'offers', label: 'Cards & loans' },
  { id: 'stories', label: 'Stories' },
  { id: 'contact', label: 'Contact' },
];

export function SiteHeader({ overHero }: { overHero: boolean }) {
  const { session } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const transparent = overHero && !scrolled && !menuOpen;
  const textTone = transparent ? 'text-white' : 'text-slate-900';

  const go = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
        transparent ? 'bg-transparent' : 'border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-4 sm:px-8">
        <button type="button" onClick={() => go(() => navigate('/'))} className={`flex items-center gap-3 ${textTone}`}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30">
            <Landmark className="h-5 w-5" aria-hidden />
          </span>
          <span className="text-lg font-bold tracking-tight">Eagle Federal Credit Union</span>
        </button>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => go(() => scrollToSection(link.id))}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition hover:bg-white/15 ${textTone}`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {session ? (
            <button type="button" onClick={() => navigate('/dashboard')} className={buttonVariants.dark}>
              My dashboard
            </button>
          ) : (
            <button type="button" onClick={() => navigate('/sign-in')} className={`${buttonVariants.outline} ${transparent ? 'border-white/40 bg-white/10 text-white hover:bg-white/20' : ''}`}>
              Sign in
            </button>
          )}
          <button type="button" onClick={() => navigate('/open-account')} className={buttonVariants.primary}>
            Open account
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          className={`rounded-xl p-2 md:hidden ${textTone}`}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-5 pb-6 pt-3 shadow-xl md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => go(() => scrollToSection(link.id))}
                className="rounded-xl px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                {link.label}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => go(() => navigate(session ? '/dashboard' : '/sign-in'))} className={buttonVariants.outline}>
              {session ? 'Dashboard' : 'Sign in'}
            </button>
            <button type="button" onClick={() => go(() => navigate('/open-account'))} className={buttonVariants.primary}>
              Open account
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
