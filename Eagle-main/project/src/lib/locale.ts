export interface CurrencyOption {
  code: string;
  name: string;
}

const FALLBACK_CURRENCY_CODES = [
  'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY', 'HKD', 'SGD', 'INR',
  'NGN', 'ZAR', 'KES', 'GHS', 'EGP', 'AED', 'SAR', 'BRL', 'MXN', 'ARS', 'SEK', 'NOK', 'DKK',
];

let currencyCache: CurrencyOption[] | null = null;
let countryCache: string[] | null = null;

export function listCurrencies(): CurrencyOption[] {
  if (currencyCache) return currencyCache;
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  const codes = intl.supportedValuesOf ? intl.supportedValuesOf('currency') : FALLBACK_CURRENCY_CODES;
  const names = new Intl.DisplayNames(['en'], { type: 'currency' });
  currencyCache = codes
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return currencyCache;
}

export function listCountries(): string[] {
  if (countryCache) return countryCache;
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const found = new Set<string>();
  for (let first = 65; first <= 90; first += 1) {
    for (let second = 65; second <= 90; second += 1) {
      const code = String.fromCharCode(first, second);
      const name = names.of(code);
      if (name && name !== code) found.add(name);
    }
  }
  countryCache = [...found].sort((a, b) => a.localeCompare(b));
  return countryCache;
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
