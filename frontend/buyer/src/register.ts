// Government records from India Property Register, through the iSmart Realty server (which holds the API key and keeps
// each answer, since every lookup is paid). The features show only when the server has a key.
import { buyerApi } from './api';

export type RegisterRera = { regNo: string; state: string; fetchedAt?: string; source: string; project: null | { regNo: string; name?: string; promoter?: string; status?: string; place?: string; registered?: string; completion?: string; url?: string } };
export type RegisterRate = { use: string; zone?: string; locality?: string; rate?: number; low?: number; median?: number; high?: number; per?: string; year?: string; source?: string };
export type RegisterRates = { level: 'village' | 'district' | null; place: string | null; rates: RegisterRate[]; fetchedAt?: string; source: string };
export type RegisterEvent = { title: string; date?: string; status?: string };
export type RegisterLand = { survey: string; village: string; fetchedAt?: string; source: string; record: null | { plotNo: string; village: string; area?: string; holders: { name: string; relation?: string; share?: string; area?: string }[]; mutations: RegisterEvent[]; deeds: RegisterEvent[]; charges: RegisterEvent[]; courtCases: RegisterEvent[]; asOf?: string; note?: string; url?: string } };
export type RegisterAuction = { id: string; title: string; reserve?: number; emd?: number; date?: string; issuer?: string; place?: string; kind?: string; url?: string };
export type RegisterAuctions = { auctions: RegisterAuction[]; area: string; fetchedAt?: string; source: string };

// Asked once per app session; a failed check is asked again next time.
let status: Promise<boolean> | null = null;
export function registerEnabled() {
  status ??= buyerApi<{ enabled: boolean }>('register/status').then(r => r.enabled === true).catch(() => { status = null; return false; });
  return status;
}
const id = (propertyId: string) => `id=${encodeURIComponent(propertyId)}`;
export const registerRera = (propertyId: string) => buyerApi<RegisterRera>(`register/rera?${id(propertyId)}`);
export const registerRates = (propertyId: string) => buyerApi<RegisterRates>(`register/rates?${id(propertyId)}`);
export const registerLand = (propertyId: string, token: string) => buyerApi<RegisterLand>(`register/land?${id(propertyId)}`, { token });
export const registerAuctions = (city: string) => buyerApi<RegisterAuctions>(`register/auctions?city=${encodeURIComponent(city)}`);
