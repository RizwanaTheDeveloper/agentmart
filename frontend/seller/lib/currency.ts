import { currencies, type Rates } from './currency-math';

// Exchange rates and the chosen currency for Seller Studio (same approach as the Buyer app).
// Free daily rates (open.er-api.com, no key), kept on this device for 12 hours so the page opens at once and still works
// offline with the last rates it saw. The arithmetic is in currency-math.ts. No React here: money() in model.ts also runs on the server.
export { convert, currencies, formatMoney, rateSource, rateStatus, symbolOf, type Currency, type RateStatus, type Rates } from './currency-math';

const ratesKey = 'currency-rates-v1', currencyKey = 'seller-currency', freshFor = 12 * 3600 * 1000;
let inFlight: Promise<Rates> | null = null, latest: Rates | null = null, chosen: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
export function subscribeCurrency(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== 'undefined') window.addEventListener('storage', listener);
  return () => { listeners.delete(listener); if (typeof window !== 'undefined') window.removeEventListener('storage', listener); };
}

// The most recent rates this page has seen, so prices can be drawn at once (money() cannot wait for the network).
export const cachedRates = () => latest;
// Changes whenever the chosen currency or the rates change, for components that must redraw prices.
export const currencyVersion = () => `${currencyCode()}|${latest?.updated ?? 0}`;

export function currencyCode(): string {
  let value = chosen;
  if (value === null) { try { value = localStorage.getItem(currencyKey) || ''; } catch { value = ''; } }
  return currencies.some(item => item.code === value) ? value! : 'INR';
}
// Returns false when the device refused to store the choice (it still applies until the page is reloaded).
export function setCurrencyCode(code: string): boolean {
  chosen = code;
  let saved = true;
  try { localStorage.setItem(currencyKey, code); } catch { saved = false; }
  emit();
  return saved;
}

function saved(): Rates | null {
  try {
    const raw = localStorage.getItem(ratesKey), data = raw ? JSON.parse(raw) as Rates : null;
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
    try { localStorage.setItem(ratesKey, JSON.stringify(fresh)); } catch { /* the rates still apply for this visit */ }
    return fresh;
  } finally { clearTimeout(timer); }
}

// Returns the rates (rupees as the base). Rates from the last 12 hours are used as they are; if the service cannot be reached,
// older saved rates are used and the caller can see how old they are from `updated`.
export function getRates(): Promise<Rates> {
  inFlight ??= (async () => {
    const old = saved();
    if (old && Date.now() - old.updated < freshFor) { latest = old; emit(); return old; }
    try { latest = await download(); emit(); return latest; } catch (error) { if (old) { latest = old; emit(); return old; } throw error; }
  })().finally(() => { inFlight = null; });
  return inFlight;
}
