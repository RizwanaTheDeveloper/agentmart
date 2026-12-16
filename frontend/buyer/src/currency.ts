import AsyncStorage from '@react-native-async-storage/async-storage';
import { currencies, formatMoney as formatWith, type Rates } from '../../shared/currency-math';

// Exchange rates for the currency setting and converter. Free daily rates (open.er-api.com, no key), kept on the device for 12 hours
// so the app opens at once and still works offline with the last rates it saw. The arithmetic is in shared/currency-math.ts.
export { convert, currencies, rateSource, rateStatus, symbolOf, type Currency, type RateStatus, type Rates } from '../../shared/currency-math';

const storageKey = 'currency-rates-v1', freshFor = 12 * 3600 * 1000;
let inFlight: Promise<Rates> | null = null, latest: Rates | null = null;
// The most recent rates this session has seen, so prices can be drawn at once (money() cannot wait for the network).
export const cachedRates = () => latest;

async function saved(): Promise<Rates | null> {
  try {
    const raw = await AsyncStorage.getItem(storageKey), data = raw ? JSON.parse(raw) as Rates : null;
    return data && typeof data.updated === 'number' && data.rates && typeof data.rates === 'object' && data.rates.INR === 1 ? { ...data, fromCache: true } : null;
  } catch { return null; }
}

async function download(): Promise<Rates> {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/INR', { signal: controller.signal });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const data = await response.json() as { result?: string; rates?: Record<string, unknown> };
    if (data.result !== 'success' || !data.rates) throw Error('Unexpected response');
    const rates: Record<string, number> = { INR: 1 };
    for (const { code } of currencies) { const rate = data.rates[code]; if (typeof rate === 'number' && rate > 0) rates[code] = rate; }
    const fresh: Rates = { rates, updated: Date.now() };
    AsyncStorage.setItem(storageKey, JSON.stringify(fresh)).catch(() => undefined);
    return fresh;
  } finally { clearTimeout(timer); }
}

// Returns the rates (rupees as the base). Rates from the last 12 hours are used as they are; if the service cannot be reached,
// older saved rates are used and the caller can see how old they are from `updated`.
export function getRates(): Promise<Rates> {
  inFlight ??= (async () => {
    const old = await saved();
    if (old && Date.now() - old.updated < freshFor) return (latest = old);
    try { return (latest = await download()); } catch (error) { if (old) return (latest = old); throw error; }
  })().finally(() => { inFlight = null; });
  return inFlight;
}


// The price in the chosen currency using the rates seen this session (see shared/currency-math.ts).
export const formatMoney = (valueInr: number, code: string) => formatWith(valueInr, code, latest);
