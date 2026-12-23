import { useCryptoQuotes, formatUsd, CRYPTO_ASSETS } from '@/lib/marketData';

export function CryptoTicker() {
  const { quotes, state } = useCryptoQuotes();

  if (quotes.length === 0) {
    return (
      <div className="border-y border-slate-800 bg-slate-950 px-5 py-3 text-center text-sm text-slate-400">
        {state === 'loading' ? 'Loading live crypto prices...' : 'Live crypto prices are temporarily unavailable.'}
      </div>
    );
  }

  const loop = [...quotes, ...quotes];

  return (
    <div className="overflow-hidden border-y border-slate-800 bg-slate-950 py-3" aria-label="Live cryptocurrency prices">
      <div className="flex w-max animate-ticker gap-10 whitespace-nowrap">
        {loop.map((quote, index) => {
          const asset = CRYPTO_ASSETS.find((item) => item.symbol === quote.symbol);
          const positive = quote.change24h >= 0;
          return (
            <div key={`${quote.symbol}-${index}`} className="flex items-center gap-3 text-sm">
              <span className="font-bold text-white">{quote.symbol}</span>
              <span className="text-slate-400">{asset?.name}</span>
              <span className="font-semibold text-slate-100">{formatUsd(quote.priceUsd)}</span>
              <span className={`font-semibold ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
                {positive ? '+' : ''}
                {quote.change24h.toFixed(2)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
