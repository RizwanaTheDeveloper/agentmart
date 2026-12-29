'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { currencies, formatMoney as formatWith, type Rates } from '../../shared/currency-math';
import { EXCHANGE_RATES_INR_URL } from './constants';

// The currency Seller Studio shows prices in, same as the Buyer app's Currency setting. Prices are stored in rupees; this only changes how
// they are shown. Rates are the Buyer app's: free daily rates (open.er-api.com), kept on the device for 12 hours so the page opens at once
// and still works offline with the last rates it saw. The arithmetic is shared with the Buyer app in shared/currency-math.ts.
export { currencies, symbolOf } from '../../shared/currency-math';

const choiceKey = 'seller-currency', ratesKey = 'currency-rates-v1', freshFor = 12 * 3600 * 1000;
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
let latest: Rates | null = null;
let inFlight: Promise<Rates | null> | null = null;
let version = 0;

const emit = () => { version++; listeners.forEach(listener => listener()); };
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== 'undefined') window.addEventListener('storage', listener);
  return () => { listeners.delete(listener); if (typeof window !== 'undefined') window.removeEventListener('storage', listener); };
}
function read(key: string) {
  if (memory.has(key)) return memory.get(key)!;
  try { return typeof localStorage === 'undefined' ? '' : localStorage.getItem(key) || ''; } catch { return ''; }
}

export function currentCurrency() {
  const value = read(choiceKey);
  return currencies.some(item => item.code === value) ? value : 'INR';
}

function savedRates(): Rates | null {
  try {
    const data = JSON.parse(read(ratesKey) || 'null') as Rates | null;
    return data && typeof data.updated === 'number' && data.rates && typeof data.rates === 'object' && data.rates.INR === 1 ? { ...data, fromCache: true } : null;
  } catch { return null; }
}

async function download(): Promise<Rates> {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(EXCHANGE_RATES_INR_URL, { signal: controller.signal });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const data = await response.json() as { result?: string; rates?: Record<string, unknown> };
    if (data.result !== 'success' || !data.rates) throw Error('Unexpected response');
    const rates: Record<string, number> = { INR: 1 };
    for (const { code } of currencies) { const rate = data.rates[code]; if (typeof rate === 'number' && rate > 0) rates[code] = rate; }
    const fresh: Rates = { rates, updated: Date.now() };
    try { localStorage.setItem(ratesKey, JSON.stringify(fresh)); } catch { /* the rates still apply until the page is reloaded */ }
    return fresh;
  } finally { clearTimeout(timer); }
}

// Loads the rates (rupees as the base): recent saved rates as they are, else a fresh download, else older saved rates.
export function ensureRates(): Promise<Rates | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  inFlight ??= (async () => {
    const old = latest ?? savedRates();
    if (old && Date.now() - old.updated < freshFor) { latest = old; return old; }
    try { latest = await download(); return latest; } catch { latest = old; return old; }
  })().finally(() => { inFlight = null; emit(); });
  return inFlight;
}

// Saves the choice. Returns false if the device refused to store it (it still applies until the page is reloaded).
export function setCurrency(code: string) {
  if (!currencies.some(item => item.code === code)) return false;
  memory.set(choiceKey, code);
  let saved = true;
  try { localStorage.setItem(choiceKey, code); } catch { saved = false; }
  emit();
  if (code !== 'INR') void ensureRates();
  return saved;
}

// A price (stored in rupees) in the chosen currency, in the short form used across the app. Rupees if the rate is not known yet.
export function formatSellerMoney(valueInr: number) {
  if (!latest) latest = savedRates();
  return formatWith(valueInr, currentCurrency(), latest);
}

// Re-renders the component when the currency or its rates change, and loads the rates when a non-rupee currency is chosen.
export function useSellerCurrency() {
  const snapshot = useSyncExternalStore(subscribe, () => `${currentCurrency()}:${version}`, () => 'INR:0');
  const code = snapshot.split(':')[0];
  useEffect(() => { if (code !== 'INR') void ensureRates(); }, [code]);
  return [code, setCurrency] as const;
}
