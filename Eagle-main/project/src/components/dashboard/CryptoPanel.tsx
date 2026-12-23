import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Bitcoin, Loader2, TrendingDown, TrendingUp } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { unwrap, useAsyncData } from '@/lib/useAsyncData';
import { CRYPTO_ASSETS, formatUsd, useCryptoQuotes, useFxRates } from '@/lib/marketData';
import { refreshMarketRates } from '@/lib/marketRates';
import { formatMoney } from '@/lib/locale';
import { Field, Notice, Spinner, buttonVariants, inputClass } from '@/components/ui/primitives';

type Mode = 'buy' | 'sell';

interface CryptoHolding {
  symbol: string;
  amount: number;
}

const CRYPTO_DECIMALS = 12;

export function CryptoPanel() {
  const { profile, refreshProfile } = useAuth();
  const { quotes, state: priceState } = useCryptoQuotes();
  const { rates, state: fxState } = useFxRates();
  const holdings = useAsyncData(async () => {
    const result = await supabase.from('crypto_holdings').select('symbol, amount');
    return (unwrap(result) ?? []) as CryptoHolding[];
  }, [profile?.id]);

  const [mode, setMode] = useState<Mode>('buy');
  const [symbol, setSymbol] = useState(CRYPTO_ASSETS[0].symbol);
  const [fiatAmount, setFiatAmount] = useState('');
  const [coinAmount, setCoinAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const priceBySymbol = useMemo(() => Object.fromEntries(quotes.map((quote) => [quote.symbol, quote.priceUsd])), [quotes]);

  useEffect(() => {
    refreshMarketRates().catch(() => undefined);
  }, []);

  if (!profile) return null;

  const fiatPerUsd = rates[profile.currency];
  const coinPrice = priceBySymbol[symbol];
  const holdingRows = CRYPTO_ASSETS.map((asset) => {
    const held = holdings.data?.find((item) => item.symbol === asset.symbol)?.amount ?? 0;
    const price = priceBySymbol[asset.symbol];
    const fiatValue = price && fiatPerUsd ? held * price * fiatPerUsd : null;
    return { asset, held, fiatValue };
  }).filter((row) => row.held > 0);
  const sellableAssets = holdingRows.map((row) => row.asset);
  const selectableAssets = mode === 'buy' ? CRYPTO_ASSETS : sellableAssets;
  const selectedHolding = holdingRows.find((row) => row.asset.symbol === symbol);
  const selectedAsset = CRYPTO_ASSETS.find((asset) => asset.symbol === symbol) ?? CRYPTO_ASSETS[0];

  const buyAmountValue = Number(fiatAmount);
  const buyCoinPreview =
    Number.isFinite(buyAmountValue) && buyAmountValue > 0 && fiatPerUsd && coinPrice ? buyAmountValue / fiatPerUsd / coinPrice : null;
  const sellAmountValue = Number(coinAmount);
  const sellFiatPreview =
    Number.isFinite(sellAmountValue) && sellAmountValue > 0 && fiatPerUsd && coinPrice ? sellAmountValue * coinPrice * fiatPerUsd : null;
  const ratesReady = priceState === 'ready' && fxState === 'ready' && Boolean(fiatPerUsd);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setSuccess(null);
    if (next === 'sell' && holdingRows.length > 0 && !holdingRows.some((row) => row.asset.symbol === symbol)) {
      setSymbol(holdingRows[0].asset.symbol);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const amountValue = mode === 'buy' ? buyAmountValue : sellAmountValue;
    if (!Number.isFinite(amountValue) || amountValue <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!ratesReady) {
      setError('Live prices are unavailable right now. Please try again shortly.');
      return;
    }
    setSubmitting(true);
    try {
      await refreshMarketRates();
      if (mode === 'buy') {
        const { data, error: rpcError } = await supabase.rpc('swap_to_crypto', { p_symbol: symbol, p_fiat_amount: amountValue });
        if (rpcError) throw new Error(rpcError.message);
        const received = Number((data as { crypto_amount?: number } | null)?.crypto_amount ?? 0);
        setSuccess(`Bought ${received.toLocaleString('en-US', { maximumFractionDigits: 8 })} ${symbol} for ${formatMoney(amountValue, profile.currency)}.`);
        setFiatAmount('');
      } else {
        const { data, error: rpcError } = await supabase.rpc('sell_crypto_to_fiat', {
          p_symbol: symbol,
          p_crypto_amount: Number(amountValue.toFixed(CRYPTO_DECIMALS)),
        });
        if (rpcError) throw new Error(rpcError.message);
        const received = Number((data as { fiat_amount?: number } | null)?.fiat_amount ?? 0);
        setSuccess(`Sold ${amountValue} ${symbol} for ${formatMoney(received, profile.currency)} added to your balance.`);
        setCoinAmount('');
      }
      await refreshProfile();
      holdings.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-8">
        <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{mode === 'buy' ? 'Buy crypto' : 'Sell crypto'}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {mode === 'buy'
                  ? `Fund a crypto holding from your ${profile.currency} balance at the live market rate.`
                  : `Sell crypto you hold and add the proceeds to your ${profile.currency} balance.`}
              </p>
            </div>
            <div role="tablist" aria-label="Crypto action" className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
              {(['buy', 'sell'] as Mode[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={mode === option}
                  onClick={() => switchMode(option)}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${mode === option ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {option === 'buy' ? 'Buy / fund' : 'Sell to balance'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-slate-900 p-5 text-white">
              <p className="text-sm text-slate-400">Available balance</p>
              <p className="mt-1 text-2xl font-bold">{formatMoney(profile.balance, profile.currency)}</p>
            </div>
            <div className="rounded-2xl bg-slate-100 p-5">
              <p className="text-sm text-slate-500">Held in {selectedAsset.symbol}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {(selectedHolding?.held ?? 0).toLocaleString('en-US', { maximumFractionDigits: 8 })}
              </p>
            </div>
          </div>

          {(priceState === 'loading' || fxState === 'loading') && <Spinner label="Loading live rates" />}
          {(priceState === 'error' || fxState === 'error') && (
            <Notice tone="error">Live rates are unavailable right now. Please try again shortly.</Notice>
          )}

          {mode === 'sell' && sellableAssets.length === 0 ? (
            <Notice tone="info">You do not hold any cryptocurrency yet. Buy some first, then you can sell it back to your balance.</Notice>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={mode === 'buy' ? `Amount to spend (${profile.currency})` : `Amount to sell (${selectedAsset.symbol})`}>
                  <input
                    type="number"
                    min="0"
                    step={mode === 'buy' ? '0.01' : 'any'}
                    className={inputClass}
                    value={mode === 'buy' ? fiatAmount : coinAmount}
                    onChange={(event) => (mode === 'buy' ? setFiatAmount(event.target.value) : setCoinAmount(event.target.value))}
                    placeholder="0.00"
                  />
                </Field>
                <Field label={mode === 'buy' ? 'Coin to buy' : 'Coin to sell'}>
                  <select className={inputClass} value={symbol} onChange={(event) => setSymbol(event.target.value)}>
                    {selectableAssets.map((asset) => (
                      <option key={asset.symbol} value={asset.symbol}>
                        {asset.symbol} - {asset.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <ArrowRight className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
                <div className="min-w-0 flex-1" aria-live="polite">
                  <p className="text-sm text-slate-500">{mode === 'buy' ? 'You receive' : 'You receive in your balance'}</p>
                  <p className="truncate text-xl font-bold text-slate-900">
                    {mode === 'buy'
                      ? buyCoinPreview !== null
                        ? `${buyCoinPreview.toLocaleString('en-US', { maximumFractionDigits: 8 })} ${symbol}`
                        : `0 ${symbol}`
                      : sellFiatPreview !== null
                        ? formatMoney(sellFiatPreview, profile.currency)
                        : formatMoney(0, profile.currency)}
                  </p>
                  <p className="text-xs text-slate-500">{coinPrice ? `1 ${symbol} = ${formatUsd(coinPrice)}` : 'Waiting for a live price'}</p>
                </div>
              </div>
            </>
          )}

          {error && <Notice tone="error">{error}</Notice>}
          {success && <Notice tone="success">{success}</Notice>}

          <button
            type="submit"
            disabled={submitting || !ratesReady || (mode === 'sell' && sellableAssets.length === 0)}
            className={`${buttonVariants.primary} w-full sm:w-auto`}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {submitting ? 'Processing...' : mode === 'buy' ? 'Confirm purchase' : 'Confirm sale'}
          </button>
        </form>

        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-bold text-slate-900">Live market</h2>
          {priceState === 'loading' ? (
            <Spinner label="Loading prices" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {CRYPTO_ASSETS.map((asset) => {
                const quote = quotes.find((item) => item.symbol === asset.symbol);
                const up = (quote?.change24h ?? 0) >= 0;
                return (
                  <li key={asset.symbol} className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <p className="font-semibold text-slate-900">{asset.name}</p>
                      <p className="text-xs text-slate-500">{asset.symbol}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-slate-900">{quote ? formatUsd(quote.priceUsd) : '--'}</p>
                      <p className={`flex items-center justify-end gap-1 text-xs font-semibold ${up ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {up ? <TrendingUp className="h-3 w-3" aria-hidden /> : <TrendingDown className="h-3 w-3" aria-hidden />}
                        {quote ? `${quote.change24h.toFixed(2)}%` : '--'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <aside className="space-y-4 rounded-3xl bg-slate-900 p-6 text-slate-200 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
            <Bitcoin className="h-5 w-5" aria-hidden />
          </span>
          <h2 className="text-lg font-bold text-white">Your crypto holdings</h2>
        </div>
        {holdings.loading ? (
          <Spinner label="Loading holdings" />
        ) : holdings.error ? (
          <div className="space-y-3">
            <Notice tone="error">We could not load your holdings: {holdings.error}</Notice>
            <button type="button" onClick={holdings.reload} className={buttonVariants.outline}>
              Try again
            </button>
          </div>
        ) : holdingRows.length === 0 ? (
          <p className="text-sm leading-relaxed text-slate-400">You do not hold any cryptocurrency yet. Purchases you make will appear here.</p>
        ) : (
          <ul className="space-y-3">
            {holdingRows.map((row) => (
              <li key={row.asset.symbol} className="rounded-2xl bg-white/5 p-4">
                <p className="text-sm text-slate-400">{row.asset.name}</p>
                <p className="font-semibold text-white">
                  {row.held.toLocaleString('en-US', { maximumFractionDigits: 8 })} {row.asset.symbol}
                </p>
                <p className="text-sm text-emerald-300">
                  {row.fiatValue !== null ? `about ${formatMoney(row.fiatValue, profile.currency)}` : 'Value unavailable'}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs leading-relaxed text-slate-500">Values are indicative and follow the live market rate.</p>
      </aside>
    </div>
  );
}
