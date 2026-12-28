import { sellerAddress } from './seller/config';
import { createReadCache } from './request-cache';
import type { BuyerListing } from './data/listings';

// kind: "promotions" for a new listing sent to every buyer with Promotional notifications on, "listings" for one matching their interests.
export type ListingAlert = { id: string; kind?: 'listings' | 'promotions' | 'savedSearches' | 'priceDrops' | 'visits'; propertyId: string; title: string; body: string; at: string };
export type SavedSearch = { id: string; name: string; city: string; type: string; purpose: string; minPrice: number; maxPrice: number; enabled: boolean; created: string };
export type BuyerUser = { id: string; name: string; email: string };
export type BuyerSession = { token: string; user: BuyerUser; expires: number };
export type EnquiryMessage = { from: 'buyer' | 'seller'; body: string; at: string };
export type BuyerEnquiry = { id: string; propertyId: string; message: string; created: string; status: string; stage: string; updated?: string; messages?: EnquiryMessage[]; followUp?: string; sellerSeenAt?: string; buyerSeenAt?: string };
export class ApiError extends Error {
  // data: the server's whole answer, such as the access summary that comes with a paywall (402).
  constructor(message: string, public status: number, public data?: unknown) { super(message); }
}
// The free seller server sleeps when idle and can take about a minute to wake, so wait longer and retry a read once.
export async function buyerApi<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  try { return await buyerRequest<T>(path, options); }
  catch (error) {
    if (error instanceof ApiError || (options.method && options.method !== 'GET')) throw error;
    return buyerRequest<T>(path, options);
  }
}
// Wakes the sleeping free listings server in the background when the app opens, so the property list is not stuck on the old copy.
let warmedAt = 0;
export function warmBuyerApi() {
  if (Date.now() - warmedAt < 4 * 60 * 1000) return;
  try {
    const base = process.env.EXPO_PUBLIC_API_URL || sellerAddress().url;
    if (!base) return;
    warmedAt = Date.now();
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 90000);
    void fetch(new URL('/api/health', base).toString(), { signal: controller.signal }).catch(() => { warmedAt = 0; }).finally(() => clearTimeout(timer));
  } catch { /* Not configured: nothing to wake. */ }
}
async function buyerRequest<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const base = process.env.EXPO_PUBLIC_API_URL || sellerAddress().url;
    const response = await fetch(new URL(`/api/buyer/${path}`, base).toString(), {
      method: options.method || 'GET', signal: controller.signal,
      headers: { ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    let result;
    try { result = await response.json(); } catch { throw new ApiError('The backend did not return JSON. Check the API address and database setup.', response.status); }
    if (!response.ok) throw new ApiError(result.error || 'Request failed.', response.status, result);
    return result as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error('Cannot reach the backend. Keep the server running and connect your phone to the same Wi-Fi.');
  } finally { clearTimeout(timer); }
}
// Only simultaneous public catalogue reads are shared. Manual refresh stays fresh.
const readPublished = createReadCache<BuyerListing[]>(0, 1);
export function publishedListings() {
  const base = process.env.EXPO_PUBLIC_API_URL || sellerAddress().url;
  return readPublished(base, loadPublishedListings);
}

async function loadPublishedListings() {
  const listings: BuyerListing[] = [];
  let offset: number | null = 0;
  do {
    const page: { listings: BuyerListing[]; nextOffset: number | null } = await buyerApi(`listings?limit=100&offset=${offset}`);
    listings.push(...page.listings);
    offset = page.nextOffset;
  } while (offset !== null);
  return listings;
}

export type PricePredictionPoint = {
  year: number;
  predictedPrice: number;
  appreciation: number;
  lower95: number | null;
  upper95: number | null;
  lower80: number | null;
  upper80: number | null;
};

export type PricePredictionResponse = {
  success: boolean;
  provider: string;
  model: string;
  baseYear: number;
  currentPrice: number;
  forecastYears: number;
  finalPredictedPrice: number;
  totalAppreciation: number;
  annualizedGrowth: number;
  predictions: PricePredictionPoint[];
};

// The prediction service is part of the iSmart Realty backend (port 4000). Use the configured address, else the account
// service address, else (during development) the computer running Expo, which a phone can reach. 'localhost' on a phone is the phone itself.
function predictionBaseUrl() {
  const configured = process.env.EXPO_PUBLIC_PREDICTION_API_URL?.trim();
  if (configured) return configured;
  const account = process.env.EXPO_PUBLIC_AUTH_API_URL?.trim();
  if (account) return account.replace(/\/api\/v1\/?$/, '');
  try { const dev = new URL(sellerAddress().url); return `${dev.protocol}//${dev.hostname}:4000`; } catch { return 'http://localhost:4000'; }
}

const predictionCache = new Map<string, PricePredictionResponse>();

export async function getPricePrediction(
  prices: number[],
  years: number = 10,
  token?: string,
): Promise<PricePredictionResponse> {
  const baseUrl = predictionBaseUrl();
  // The same series and years give the same forecast, so a repeat tap answers instantly.
  const cacheKey = `${baseUrl}|${years}|${prices.join(',')}`;
  const cached = predictionCache.get(cacheKey);
  if (cached) return cached;

  const controller = new AbortController();
  // Fail in 25 seconds, not a minute, so a wrong or unreachable address is reported quickly.
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {

    const response = await fetch(
      `${baseUrl.replace(/\/$/, '')}/api/v1/price-prediction/forecast`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token
            ? { Authorization: `Bearer ${token}` }
            : {}),
        },
        body: JSON.stringify({ prices, years }),
      },
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || 'Price prediction failed.',
      );
    }

    if (
      !result.success ||
      !Array.isArray(result.predictions) ||
      result.predictions.length !== years
    ) {
      throw new Error('Invalid forecast response.');
    }

    predictionCache.set(cacheKey, result as PricePredictionResponse);
    return result as PricePredictionResponse;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`Prediction request timed out. The app tried ${baseUrl}. Check that the backend is running and your phone is on the same Wi-Fi as your computer.`);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}


export type BuyerVisit = { id: string; enquiryId: string; propertyId: string; scheduled: string; status: string; proposedBy: 'buyer' | 'seller'; buyerConfirmed: boolean; rescheduleCount: number; cancelReason: string; canChange: boolean; canReschedule: boolean };
