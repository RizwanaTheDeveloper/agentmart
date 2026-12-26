// Airaa's property search: the filters Gemini picks from a message, and the check that a listing matches them.
// The listings come from the published listings the server gives (buyer.ts); the search only reads them.
export type BotRole = 'buyer' | 'seller';
export type BotQuery = { city?: string; locality?: string; type?: string; purpose?: 'Sale' | 'Rent'; bedrooms?: number; minPrice?: number; maxPrice?: number; facing?: string };
// The reply when a search matches nothing. The server writes it, so it never contradicts the cards (there are none).
export function botNoMatch(lang: "en" | "te" | "hi") {
  return { en: "No published listing matches that search yet. Try a wider price range or another area.", te: "ఈ శోధనకు ఇంకా ప్రచురించిన జాబితా ఏదీ సరిపోలలేదు. ధర పరిధిని పెంచండి లేదా మరో ప్రాంతాన్ని ప్రయత్నించండి.", hi: "इस खोज से अभी कोई प्रकाशित लिस्टिंग मेल नहीं खाती। कीमत की सीमा बढ़ाएँ या कोई दूसरा इलाका आज़माएँ।" }[lang];
}

// The reply when nothing is within the budget, and the closest listings are shown instead. The server writes it.
export function botNearMatch(lang: "en" | "te" | "hi") {
  return { en: "No listing is within this budget yet. These are the closest matches, and their price is above your limit.", te: "ఈ బడ్జెట్‌లో ఇంకా జాబితా ఏదీ లేదు. ఇవి దగ్గరి సరిపోలికలు; వీటి ధర మీ పరిమితికి మించి ఉంది.", hi: "इस बजट में अभी कोई लिस्टिंग नहीं है। ये सबसे करीबी विकल्प हैं; इनकी कीमत आपकी सीमा से ऊपर है।" }[lang];
}

export type BotListing ={ id: string; title: string; type: string; purpose: string; price: number; area: number; unit: string; city: string; locality: string; facing?: string; bedrooms?: number; photo?: string };

export function botMatches(listing: BotListing, q: BotQuery) {
  const same = (a?: string, b?: string) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
  if (q.city && !same(listing.city, q.city)) return false;
  if (q.locality && !same(listing.locality, q.locality)) return false;
  if (q.type && !same(listing.type, q.type)) return false;
  if (q.purpose && !same(listing.purpose, q.purpose)) return false;
  if (q.bedrooms && listing.bedrooms !== q.bedrooms) return false;
  if (q.facing && !(listing.facing || '').toLowerCase().replace(/[- ]/, '-').includes(q.facing)) return false;
  if (q.maxPrice && !(listing.price <= q.maxPrice)) return false;
  if (q.minPrice && !(listing.price >= q.minPrice)) return false;
  return true;
}

// Keeps only known fields with sane values, for a previous search the app sends back.
export function botCleanQuery(value: unknown): BotQuery | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>, q: BotQuery = {};
  const str = (x: unknown) => typeof x === 'string' && x.trim() && x.length <= 80 ? x.trim() : undefined;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x > 0 && x < 1e12 ? x : undefined;
  q.city = str(v.city); q.locality = str(v.locality); q.type = str(v.type); q.facing = str(v.facing);
  q.purpose = v.purpose === 'Rent' || v.purpose === 'Sale' ? v.purpose : undefined;
  q.bedrooms = num(v.bedrooms) && Number.isInteger(v.bedrooms) && (v.bedrooms as number) <= 20 ? v.bedrooms as number : undefined;
  q.minPrice = num(v.minPrice); q.maxPrice = num(v.maxPrice);
  for (const key of Object.keys(q) as (keyof BotQuery)[]) if (q[key] === undefined) delete q[key];
  return Object.keys(q).length ? q : undefined;
}
