// Currency arithmetic with no storage or network, so it can be tested on its own. The live rates and caching are in currency.ts.
export type Currency = { code: string; name: string; symbol?: string };
export const currencies: Currency[] = [
  { code: 'INR', symbol: '₹', name: 'Indian rupee' }, { code: 'USD', symbol: '$', name: 'US dollar' }, { code: 'EUR', symbol: '€', name: 'Euro' }, { code: 'GBP', symbol: '£', name: 'British pound' },
  { code: 'AED', name: 'UAE dirham' }, { code: 'SAR', name: 'Saudi riyal' }, { code: 'QAR', name: 'Qatari riyal' }, { code: 'KWD', name: 'Kuwaiti dinar' },
  { code: 'OMR', name: 'Omani rial' }, { code: 'BHD', name: 'Bahraini dinar' }, { code: 'SGD', symbol: 'S$', name: 'Singapore dollar' }, { code: 'MYR', name: 'Malaysian ringgit' },
  { code: 'AUD', symbol: 'A$', name: 'Australian dollar' }, { code: 'NZD', symbol: 'NZ$', name: 'New Zealand dollar' }, { code: 'CAD', symbol: 'C$', name: 'Canadian dollar' }, { code: 'CHF', name: 'Swiss franc' },
  { code: 'JPY', symbol: '¥', name: 'Japanese yen' }, { code: 'CNY', symbol: 'CN¥', name: 'Chinese yuan' }, { code: 'THB', name: 'Thai baht' },
];

// Rates are "units of each currency per 1 rupee". fromCache: true when they came from this device's saved copy, not from the service this session.
export type Rates = { rates: Record<string, number>; updated: number; fromCache?: boolean };
export const rateSource = 'open.er-api.com (daily rates)';

// fresh: fetched this session; cached: saved on this device within the last 24 hours; stale: older than that.
// ("Unavailable" is when there are no rates at all, so there is nothing to classify.)
export type RateStatus = 'fresh' | 'cached' | 'stale';
export function rateStatus(data: Rates, now = Date.now()): RateStatus {
  if (!data.fromCache) return 'fresh';
  return now - data.updated < 24 * 3600 * 1000 ? 'cached' : 'stale';
}

export function convert(amount: number, from: string, to: string, data: Rates): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  if (from === to) return amount; // no rates needed
  const a = data.rates[from], b = data.rates[to];
  return a > 0 && b > 0 ? (amount / a) * b : null;
}

export const symbolOf = (code: string) => currencies.find(item => item.code === code)?.symbol || `${code} `;

// A price (stored in rupees) in the chosen currency, in the short form used across the app: ₹25L / ₹1.3Cr in rupees, $32.5K / $1.2M elsewhere.
// If the chosen currency's rate is not known, the price is shown in rupees rather than guessed.
export function formatMoney(valueInr: number, code: string, data: Rates | null): string {
  const fmt = (x: number, places: number) => String(Math.round(x * 10 ** places) / 10 ** places);
  const rate = data?.rates[code] ?? 0;
  if (code === 'INR' || !(rate > 0)) {
    const n = Math.abs(valueInr), sign = valueInr < 0 ? '-' : '';
    if (n >= 10000000) return `${sign}₹${fmt(n / 10000000, 2)}Cr`;
    if (n >= 100000) return `${sign}₹${fmt(n / 100000, 2)}L`;
    return `${sign}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)}`;
  }
  const value = valueInr * rate, n = Math.abs(value), sign = value < 0 ? '-' : '', symbol = symbolOf(code);
  if (n >= 1e9) return `${sign}${symbol}${fmt(n / 1e9, 2)}B`;
  if (n >= 1e6) return `${sign}${symbol}${fmt(n / 1e6, 2)}M`;
  if (n >= 1e3) return `${sign}${symbol}${fmt(n / 1e3, 1)}K`;
  return `${sign}${symbol}${new Intl.NumberFormat('en-US', { maximumFractionDigits: n < 10 ? 2 : 0 }).format(n)}`;
}
