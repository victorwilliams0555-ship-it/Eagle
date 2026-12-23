import { useMemo, useState } from 'react';
import { ArrowDownUp, ArrowRight, Info } from 'lucide-react';
import { CRYPTO_ASSETS, fiatNameMap, formatUsd, useCryptoQuotes, useFxRates } from '@/lib/marketData';
import { navigate } from '@/lib/navigation';
import { Field, inputClass, buttonVariants } from '@/components/ui/primitives';

interface SwapOption {
  code: string;
  name: string;
  kind: 'crypto' | 'fiat';
}

export function SwapWidget() {
  const { quotes, state: priceState } = useCryptoQuotes();
  const { rates, state: fxState } = useFxRates();
  const [amount, setAmount] = useState('1000');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('BTC');

  const options = useMemo<SwapOption[]>(() => {
    const cryptoOptions: SwapOption[] = CRYPTO_ASSETS.map((asset) => ({ code: asset.symbol, name: asset.name, kind: 'crypto' }));
    const names = fiatNameMap();
    const fiatCodes = Object.keys(rates).length > 0 ? Object.keys(rates) : ['USD'];
    const fiatOptions: SwapOption[] = fiatCodes
      .map((code) => ({ code, name: names[code] ?? code, kind: 'fiat' as const }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return [...fiatOptions, ...cryptoOptions];
  }, [rates]);

  const priceBySymbol = useMemo(() => Object.fromEntries(quotes.map((quote) => [quote.symbol, quote.priceUsd])), [quotes]);

  const usdPerUnit = (code: string): number | null => {
    if (priceBySymbol[code] !== undefined) return priceBySymbol[code];
    if (code === 'USD') return 1;
    const rate = rates[code];
    return rate ? 1 / rate : null;
  };

  const numericAmount = Number(amount);
  const fromUsd = usdPerUnit(from);
  const toUsd = usdPerUnit(to);
  const hasQuote = Number.isFinite(numericAmount) && numericAmount > 0 && fromUsd !== null && toUsd !== null && toUsd > 0;
  const result = hasQuote ? (numericAmount * fromUsd) / toUsd : null;
  const unitRate = fromUsd !== null && toUsd !== null && toUsd > 0 ? fromUsd / toUsd : null;

  const isToCrypto = options.find((option) => option.code === to)?.kind === 'crypto';
  const fromOption = options.find((option) => option.code === from);
  const toOption = options.find((option) => option.code === to);

  const swapDirection = () => {
    setFrom(to);
    setTo(from);
  };

  const formatResult = (value: number) => {
    if (isToCrypto) return value.toLocaleString('en-US', { maximumFractionDigits: 6 });
    return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const ratesLoading = priceState === 'loading' || fxState === 'loading';
  const ratesUnavailable = priceState === 'error' && quotes.length === 0;

  return (
    <section id="swap" className="scroll-mt-24 bg-slate-50 py-24">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:items-center">
        <div className="space-y-6">
          <span className="text-sm font-semibold uppercase tracking-widest text-emerald-600">Crypto swap</span>
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl">
            Convert between crypto and any world currency.
          </h2>
          <p className="text-lg leading-relaxed text-slate-600">
            Check live indicative quotes for Bitcoin, Ethereum, Solana and more against every currency we support. Open an account to execute swaps from your dashboard.
          </p>
          <ul className="space-y-3 text-sm text-slate-700">
            <li className="flex items-center gap-3"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Quotes updated automatically while you browse</li>
            <li className="flex items-center gap-3"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Over 150 fiat currencies and 8 major cryptocurrencies</li>
            <li className="flex items-center gap-3"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />No hidden spread shown on the quote</li>
          </ul>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8">
          <div className="space-y-5">
            <Field label="You pay">
              <div className="grid grid-cols-[1fr_1.2fr] gap-3">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className={inputClass}
                  aria-label="Amount to pay"
                />
                <select value={from} onChange={(event) => setFrom(event.target.value)} className={inputClass} aria-label="Pay with">
                  {options.map((option) => (
                    <option key={`from-${option.code}`} value={option.code}>
                      {option.code} - {option.name}
                    </option>
                  ))}
                </select>
              </div>
            </Field>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={swapDirection}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition duration-300 hover:rotate-180 hover:border-emerald-400 hover:text-emerald-600"
                aria-label="Reverse currencies"
              >
                <ArrowDownUp className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <Field label="You receive">
              <div className="grid grid-cols-[1fr_1.2fr] gap-3">
                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[15px] font-semibold text-slate-900" aria-live="polite">
                  {result !== null ? formatResult(result) : ratesLoading ? 'Loading...' : '--'}
                </div>
                <select value={to} onChange={(event) => setTo(event.target.value)} className={inputClass} aria-label="Receive">
                  {options.map((option) => (
                    <option key={`to-${option.code}`} value={option.code}>
                      {option.code} - {option.name}
                    </option>
                  ))}
                </select>
              </div>
            </Field>

            <div className="rounded-2xl bg-slate-900 p-5 text-sm text-slate-200">
              {ratesUnavailable ? (
                <p className="flex items-start gap-2 text-slate-300">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  Live rates are unavailable right now. Please try again shortly.
                </p>
              ) : unitRate !== null && fromOption && toOption ? (
                <div className="space-y-1">
                  <p className="font-semibold text-white">
                    1 {fromOption.code} = {formatResult(unitRate)} {toOption.code}
                  </p>
                  <p className="text-slate-400">
                    {fromOption.kind === 'crypto' && priceBySymbol[fromOption.code] !== undefined
                      ? `${fromOption.code} is trading at ${formatUsd(priceBySymbol[fromOption.code])}`
                      : 'Indicative mid-market rate'}
                  </p>
                </div>
              ) : (
                <p className="text-slate-400">Enter an amount to see a live quote.</p>
              )}
            </div>

            <button type="button" onClick={() => navigate('/open-account')} className={`${buttonVariants.primary} w-full py-4 text-base`}>
              Open an account to swap
              <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
            <p className="text-center text-xs text-slate-500">Quotes are indicative and change with the market. Not financial advice.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
