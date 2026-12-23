import { Landmark, Mail, MapPin, Phone } from 'lucide-react';
import { navigate, scrollToSection } from '@/lib/navigation';

const OFFICES = [
  { city: 'New Orleans, Louisiana', country: 'United States', address: 'New Orleans, Louisiana, USA' },
  { city: 'Frankfurt am Main', country: 'Germany', address: 'Junghofstraße, Frankfurt am Main, Germany' },
  { city: 'London', country: 'United Kingdom', address: '30 Gresham Street, London EC2V 7PG, United Kingdom' },
];

export function SiteFooter() {
  return (
    <footer id="contact" className="scroll-mt-24 bg-slate-950 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.2fr_2fr]">
        <div className="space-y-6">
          <div className="flex items-center gap-3 text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Landmark className="h-5 w-5" aria-hidden />
            </span>
            <span className="text-lg font-bold">Eagle Federal Credit Union</span>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-slate-400">
            Global banking for individuals and businesses, with accounts in every major currency, cards, loans and crypto market access.
          </p>
          <div className="space-y-3 text-sm">
            <a href="mailto:contact@eaglelfcu.online" className="flex items-center gap-3 font-medium text-white transition hover:text-emerald-300">
              <Mail className="h-4 w-4 text-emerald-400" aria-hidden />
              contact@eaglelfcu.online
            </a>
            <a href="tel:+16694993732" className="flex items-center gap-3 font-medium text-white transition hover:text-emerald-300">
              <Phone className="h-4 w-4 text-emerald-400" aria-hidden />
              +1 669 499 3732
            </a>
          </div>
        </div>

        <div className="grid gap-8 sm:grid-cols-3">
          {OFFICES.map((office) => (
            <div key={office.city} className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <MapPin className="h-4 w-4 text-emerald-400" aria-hidden />
                {office.city}
              </div>
              <p className="text-sm leading-relaxed text-slate-400">{office.address}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} Eagle Federal Credit Union. All rights reserved.</p>
          <div className="flex gap-5">
            <button type="button" onClick={() => scrollToSection('offers')} className="transition hover:text-slate-300">Cards & loans</button>
            <button type="button" onClick={() => navigate('/sign-in')} className="transition hover:text-slate-300">Customer sign in</button>
            <button type="button" onClick={() => navigate('/open-account')} className="transition hover:text-slate-300">Open an account</button>
          </div>
        </div>
      </div>
    </footer>
  );
}
