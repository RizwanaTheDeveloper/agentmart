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
// Every request to the API server (buyer routes and the seller's own routes) fails with an ApiError: status 0 when the server
// cannot be reached or does not answer in time, otherwise the HTTP status from the server.
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
// The same class under the name the seller screens used before, so their error checks keep working.
export const SellerApiError = ApiError;

export type ApiOptions = { method?: string; token?: string; body?: unknown };

// The API server's base address (no trailing slash). EXPO_PUBLIC_API_URL wins, else the address from seller/config.
export function apiBase() {
  return (process.env.EXPO_PUBLIC_API_URL || sellerAddress().url).replace(/\/+$/, '');
}

// The one request function for the API server. `route` is the path after /api/, for example "buyer/listings" or "workspace".
// It sends the account token, waits up to 60 seconds, reads the JSON reply and turns every failure into an ApiError.
// A sleeping free server can take about a minute to wake, so a GET that failed to connect is retried once.
export async function apiCall<T>(route: string, options: ApiOptions = {}): Promise<T> {
  try { return await apiRequest<T>(route, options); }
  catch (error) {
    if (!(error instanceof ApiError) || error.status !== 0 || (options.method && options.method !== 'GET')) throw error;
    return apiRequest<T>(route, options);
  }
}

// A seller route (/api/<path>) on the same server, for example sellerApi('workspace', { token }).
export function sellerApi<T>(path: string, options: ApiOptions = {}): Promise<T> {
  return apiCall<T>(path, options);
}

// The full address of a buyer API route, for requests that need the raw response (files).
export function buyerUrl(path: string) {
  return `${apiBase()}/api/buyer/${path}`;
}
export function buyerApi<T>(path: string, options: ApiOptions = {}): Promise<T> {
  return apiCall<T>(`buyer/${path}`, options);
}
// Wakes the sleeping free listings server in the background when the app opens, so the property list is not stuck on the old copy.
let warmedAt = 0;
export function warmBuyerApi() {
  if (Date.now() - warmedAt < 4 * 60 * 1000) return;
  try {
    const base = apiBase();
    if (!base) return;
    warmedAt = Date.now();
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 90000);
    void fetch(`${base}/api/health`, { signal: controller.signal }).catch(() => { warmedAt = 0; }).finally(() => clearTimeout(timer));
  } catch { /* Not configured: nothing to wake. */ }
}
async function apiRequest<T>(route: string, options: ApiOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  const hasBody = options.body !== undefined;
  try {
    const base = apiBase();
    if (!base) throw new ApiError('Seller Studio is not configured for this build.', 0);
    const response = await fetch(`${base}/api/${route}`, {
      method: options.method || (hasBody ? 'POST' : 'GET'), signal: controller.signal,
      headers: { ...(hasBody ? { 'Content-Type': 'application/json' } : {}), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
      ...(hasBody ? { body: JSON.stringify(options.body) } : {}),
    });
    let result;
    try { result = await response.json(); } catch { throw new ApiError('The backend did not return JSON. Check the API address and database setup.', response.status); }
    if (!response.ok) throw new ApiError(typeof result?.error === 'string' ? result.error : 'Request failed.', response.status);
    return result as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('Cannot reach the backend. Keep the server running and connect your phone to the same Wi-Fi.', 0);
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
const predictionCache = new Map<string, PricePredictionResponse>();

// Future price trends cost coins. The server asks first: a 428 error (ApiError) asks the buyer to confirm, and the same call is
// sent again with payWith set to true. A repeat of the same series and years is kept on the phone and costs nothing.
export async function getPricePrediction(
  prices: number[],
  years: number = 10,
  token?: string,
  payWith = false,
): Promise<PricePredictionResponse> {
  const cacheKey = years + '|' + prices.join(',');
  const cached = predictionCache.get(cacheKey);
  if (cached) return cached;

  const result = await buyerApi<PricePredictionResponse>('trends/forecast', { method: 'POST', token, body: { prices, years, payWith } });
  if (!Array.isArray(result.predictions) || result.predictions.length !== years) throw new Error('Invalid forecast response.');
  predictionCache.set(cacheKey, result);
  return result;
}


export type BuyerVisit = { id: string; enquiryId: string; propertyId: string; scheduled: string; status: string; proposedBy: 'buyer' | 'seller'; buyerConfirmed: boolean; rescheduleCount: number; cancelReason: string; canChange: boolean; canReschedule: boolean };
