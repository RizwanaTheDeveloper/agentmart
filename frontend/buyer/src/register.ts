// Government records from India Property Register, through the iSmart Realty server (which holds the API key and keeps
// each answer, since every lookup is paid). The features show only when the server has a key.
import type { CourtCase, CourtSearch, CourtSearchKind } from '../../shared/court-case';
import type { LegalAnswer, LegalRestriction } from '../../shared/legal-report';
import type { LookupAnswer, LookupKind } from '../../shared/record-lookup';
import { buyerApi } from './api';

export type RegisterRera = { regNo: string; state: string; fetchedAt?: string; source: string; project: null | { regNo: string; name?: string; promoter?: string; status?: string; place?: string; registered?: string; completion?: string; url?: string } };
export type RegisterRate = { use: string; zone?: string; locality?: string; rate?: number; low?: number; median?: number; high?: number; per?: string; year?: string; source?: string };
export type RegisterRates = { level: 'village' | 'district' | null; place: string | null; rates: RegisterRate[]; fetchedAt?: string; source: string };
export type RegisterEvent = { title: string; date?: string; status?: string };
export type RegisterLand = { survey: string; village: string; fetchedAt?: string; source: string; record: null | { plotNo: string; village: string; area?: string; holders: { name: string; relation?: string; share?: string; area?: string }[]; mutations: RegisterEvent[]; deeds: RegisterEvent[]; charges: RegisterEvent[]; courtCases: RegisterEvent[]; asOf?: string; note?: string; url?: string } };

// Asked once per app session; a failed check is asked again next time.
let status: Promise<boolean> | null = null;
export function registerEnabled() {
  status ??= buyerApi<{ enabled: boolean }>('register/status').then(r => r.enabled === true).catch(() => { status = null; return false; });
  return status;
}
// A court case by CNR number (eCourtsIndia), which has its own server key.
export const courtCaseEnabled = () => buyerApi<{ enabled: boolean }>('court/status').then(r => r.enabled === true).catch(() => false);
export const courtCaseSearch = (by: CourtSearchKind, words: string, state: string, token: string) => buyerApi<CourtSearch>(`court/search?${new URLSearchParams({ by, words, state }).toString()}`, { token });
export const courtCaseLookup = (cnr: string, token: string) => buyerApi<CourtCase>(`court/case?cnr=${encodeURIComponent(cnr)}`, { token });
const id = (propertyId: string) => `id=${encodeURIComponent(propertyId)}`;
export const registerRera = (propertyId: string) => buyerApi<RegisterRera>(`register/rera?${id(propertyId)}`);
export const registerRates = (propertyId: string) => buyerApi<RegisterRates>(`register/rates?${id(propertyId)}`);
export const registerLand = (propertyId: string, token: string) => buyerApi<RegisterLand>(`register/land?${id(propertyId)}`, { token });
export const registerLegal = ({ lgd, ...query }: { state: string; village: string; survey: string; rera: string; lgd?: number }, token: string) =>
  buyerApi<LegalAnswer>(`register/legal?${new URLSearchParams({ ...query, ...(lgd ? { lgd: String(lgd) } : {}) }).toString()}`, { token });
export const registerLookup = (query: { kind: LookupKind; state: string; number: string }, token: string) => buyerApi<LookupAnswer>(`register/lookup?${new URLSearchParams(query).toString()}`, { token });
export type RegisterRestricted = { survey: string; village: string | null; entries: LegalRestriction[]; listed: number; fetchedAt?: string; source: string };
export const registerRestricted = (propertyId: string) => buyerApi<RegisterRestricted>(`register/restricted?${id(propertyId)}`);
// Any tool of shared/register-tools.ts. A place name with several matches comes back as choices; send the chosen one as <param>_code.
export type RegisterToolAnswer = { tool: string; data?: unknown; choices?: { param: string; label: string; options: { value: string; label: string }[] }; fetchedAt?: string; source: string; locked?: { id: string; count: number }[] };
export const registerToolRun = (toolId: string, query: Record<string, string>, token: string) =>
  buyerApi<RegisterToolAnswer>(`register/tool?${new URLSearchParams({ tool: toolId, ...Object.fromEntries(Object.entries(query).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])) }).toString()}`, { token });
// Whether a name matches an owner in this listing's land record. Only the verdict comes back, never the owners' names.
export type RegisterVerify = { result: 'match' | 'partial' | 'nomatch' | 'unknown' | 'norecord'; survey: string; village: string; owners: number; fetchedAt?: string; source: string };
export const registerVerifySeller = (propertyId: string, name: string, token: string) =>
  buyerApi<RegisterVerify>(`register/verify-seller?${id(propertyId)}&name=${encodeURIComponent(name)}`, { token });
// Every record for a listing's plot, village and district in one answer, without people's names. 5 new reports a day per buyer.
export type RegisterReport = { title: string; place: string; matched: boolean; parts: { id: string; title: string; data?: unknown; error?: string; fetchedAt?: string }[]; source: string };
export const registerReport = (propertyId: string, token: string) => buyerApi<RegisterReport>(`register/report?${id(propertyId)}`, { token });
