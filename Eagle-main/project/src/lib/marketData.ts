import { useEffect, useState } from 'react';
import { listCurrencies } from '@/lib/locale';

export interface CryptoAsset {
  id: string;
  symbol: string;
  name: string;
}

export interface CryptoQuote {
  symbol: string;
  priceUsd: number;
  change24h: number;
}

export type LoadState = 'loading' | 'ready' | 'error';

export const CRYPTO_ASSETS: CryptoAsset[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', symbol: 'SOL', name: 'Solana' },
  { id: 'binancecoin', symbol: 'BNB', name: 'BNB' },
  { id: 'ripple', symbol: 'XRP', name: 'XRP' },
  { id: 'cardano', symbol: 'ADA', name: 'Cardano' },
  { id: 'dogecoin', symbol: 'DOGE', name: 'Dogecoin' },
  { id: 'litecoin', symbol: 'LTC', name: 'Litecoin' },
];

const PRICE_URL = `https://api.coingecko.com/api/v3/simple/price?${new URLSearchParams({
  ids: CRYPTO_ASSETS.map((asset) => asset.id).join(','),
  vs_currencies: 'usd',
  include_24hr_change: 'true',
})}`;

const FX_URL = 'https://open.er-api.com/v6/latest/USD';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function useCryptoQuotes(refreshMs = 60_000) {
  const [quotes, setQuotes] = useState<CryptoQuote[]>([]);
  const [state, setState] = useState<LoadState>('loading');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(PRICE_URL);
        if (!response.ok) throw new Error(`Price request failed (${response.status})`);
        const body: unknown = await response.json();
        if (!isRecord(body)) throw new Error('Unexpected price response');

        const next = CRYPTO_ASSETS.flatMap((asset): CryptoQuote[] => {
          const entry = body[asset.id];
          if (!isRecord(entry) || typeof entry.usd !== 'number') return [];
          return [
            {
              symbol: asset.symbol,
              priceUsd: entry.usd,
              change24h: typeof entry.usd_24h_change === 'number' ? entry.usd_24h_change : 0,
            },
          ];
        });
        if (next.length === 0) throw new Error('No prices returned');

        if (!cancelled) {
          setQuotes(next);
          setState('ready');
        }
      } catch {
        if (!cancelled) setState('error');
      }
    }

    load();
    const timer = window.setInterval(load, refreshMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [refreshMs]);

  return { quotes, state };
}

export function useFxRates() {
  const [rates, setRates] = useState<Record<string, number>>({});
  const [state, setState] = useState<LoadState>('loading');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(FX_URL);
        if (!response.ok) throw new Error(`FX request failed (${response.status})`);
        const body: unknown = await response.json();
        if (!isRecord(body) || body.result !== 'success' || !isRecord(body.rates)) {
          throw new Error('Unexpected FX response');
        }
        const parsed: Record<string, number> = {};
        for (const [code, value] of Object.entries(body.rates)) {
          if (typeof value === 'number') parsed[code] = value;
        }
        if (!cancelled) {
          setRates(parsed);
          setState('ready');
        }
      } catch {
        if (!cancelled) setState('error');
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { rates, state };
}

export function fiatNameMap(): Record<string, string> {
  return Object.fromEntries(listCurrencies().map((option) => [option.code, option.name]));
}

export function formatUsd(value: number): string {
  const digits = value >= 1 ? 2 : 6;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: digits,
  }).format(value);
}
