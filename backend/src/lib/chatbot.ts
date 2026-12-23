// Airaa, the iSmart Realty assistant: a free, rule-based chatbot. No AI service and no API key here; a message these rules do not understand
// is marked `unknown`, and chatbot-ai.ts may then answer it if the server has an AI key.
// It reads a message, picks out what the person is looking for (city, BHK, budget, type, rent or sale, facing),
// searches the published listings it is given, and answers app questions from the FAQ lists below.
// Everything here is plain functions so it can be tested without a server. Names start with "bot" because the
// test harness joins several source files into one. Telugu and Hindi live in chatbot-lang.ts.
import { botCopy, botDescribe, botDetectLang, botFaqAnswers, botMoney, botNormalize, botPlaceName, type BotLang } from './chatbot-lang';
import { botChecklist, botConvert, botEmi, botGreeting, botGeneralChips, botOffTopic, botQuestionLike, botSmallTalk, botTopic } from './chatbot-general';

export type BotRole = 'buyer' | 'seller';
export type BotQuery = { city?: string; locality?: string; type?: string; purpose?: 'Sale' | 'Rent'; bedrooms?: number; minPrice?: number; maxPrice?: number; facing?: string };
export type BotListing = { id: string; title: string; type: string; purpose: string; price: number; area: number; unit: string; city: string; locality: string; facing?: string; bedrooms?: number; photo?: string };
// A price summary of every match (not only the cards shown), so the app can show it as a small card under the answer.
export type BotStats = { count: number; avg: number; min: number; max: number; rate?: number; unit?: string };
export type BotReply = { reply: string; listings: BotListing[]; total: number; suggestions: string[]; query?: BotQuery; stats?: BotStats; faq?: string; topic?: string; unknown?: boolean; ai?: boolean };

export function botStatsOf(list: BotListing[]): BotStats | undefined {
  const priced = list.filter(l => Number.isFinite(l.price) && l.price > 0);
  if (!priced.length) return undefined;
  const prices = priced.map(l => l.price).sort((a, b) => a - b);
  const units = new Set(priced.map(l => l.unit)), unit = units.size === 1 ? [...units][0] : '';
  const perUnit = unit ? priced.filter(l => l.area > 0).map(l => l.price / l.area) : [];
  return {
    count: priced.length, avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length), min: prices[0], max: prices[prices.length - 1],
    ...(perUnit.length && unit ? { rate: Math.round(perUnit.reduce((a, b) => a + b, 0) / perUnit.length), unit } : {}),
  };
}

// A key matches whole words; a two-word key counts double and a key starting with "~" counts half (a weak hint).
type BotFaq = { id: string; keys: string[]; answer: string };

const botBuyerFaqs: BotFaq[] = [
  { id: 'find', keys: ['how find', 'how search', 'how to search', 'how do i find', 'filter', 'filters', 'discover', 'search'], answer: 'Open Discover. Search by city, locality or property name, then narrow the list with the Type, Location, Price and Sort by filters. You can also just tell me what you want, for example "2 BHK in Guntur under 50 lakhs".' },
  { id: 'save', keys: ['save', 'shortlist', 'saved', 'favourite', 'favorite', 'wishlist'], answer: 'Open the property and tap "Save to your shortlist". Your saved properties are under Saved in the menu.' },
  { id: 'compare', keys: ['compare', 'comparison', 'side by side'], answer: 'Tap "+ Compare" on a property card, then open Compare from the menu to see up to three properties side by side.' },
  { id: 'contact', keys: ['contact', 'seller number', 'call seller', 'talk to seller', 'message seller', 'whatsapp', 'phone number', 'reach seller'], answer: 'Open the property and tap "Start chat with seller" to chat inside iSmart Realty without sharing your number. If the seller shared a mobile number you can also tap "Message on WhatsApp". You need to sign in first.' },
  { id: 'replies', keys: ['reply', 'replies', 'response', 'chats', 'did seller'], answer: 'Seller replies appear in Chats. You also get a notification, which you can turn on or off in Settings → Notifications.' },
  { id: 'drafts', keys: ['enquiry', 'enquiries', 'inquiry'], answer: 'The enquiries you have sent, and the sellers\' replies, are under Chats in the menu.' },
  { id: 'loan', keys: ['bank loan', 'home loan', 'loan documents', 'documents for loan', 'loan papers'], answer: 'For a home loan on a property, banks usually ask for your identity and address proof (Aadhaar, PAN, passport or voter ID), income proof (salary slips, Form 16 or income tax returns, and bank statements), and property papers: the sale deed or title documents, the Encumbrance Certificate, the approved building plan, property tax receipts and the agreement with the seller. Each bank sets its own final list, so ask the bank before you apply.' },
  { id: 'ec', keys: ['ec', 'encumbrance', 'certificate', 'legal check', 'ownership', 'title check'], answer: 'Open a property and tap "Get Encumbrance Certificate (EC)". It explains what details you need and opens the official state registration website (IGRS Andhra Pradesh or Telangana), where you can search the EC free. An EC helps, but always check the original documents before you pay or sign.' },
  { id: 'documents', keys: ['document', 'documents', 'original documents', 'papers', 'deed'], answer: 'On a property you can ask the seller to see the original documents. The seller can allow access for 24 hours, 3 days or 7 days, and you will see it on the property once approved.' },
  { id: 'tools', keys: ['map', 'crda', 'master plan', 'legal', 'zoning', 'parcel'], answer: 'Map shows property locations and CRDA parcel boundaries. Legal links to official record portals and keeps private document checklists. CRDA master plan lets you look up CRDA plot references. These references do not prove ownership or that a plot is for sale.' },
  { id: 'prediction', keys: ['price prediction', 'future price', 'forecast', 'appreciation', 'investment', 'price trend', 'growth'], answer: 'Open a property and scroll to the price prediction chart. It estimates how prices around that property may move over the coming years. It is an estimate, not a guarantee.' },
  { id: 'verify', keys: ['verify', 'verified', 'genuine', 'fake', 'trust', 'scam', 'safe'], answer: 'iSmart Realty does not verify listings. Sellers publish their own listings, and publication does not prove ownership. Check the documents and the EC, and visit the property, before you pay or sign anything.' },
  { id: 'language', keys: ['language', 'telugu', 'hindi', 'theme', 'dark mode', 'miles', 'kilometres'], answer: 'Go to Settings → App preferences. You can choose English, Telugu or Hindi, a light or dark theme, and kilometres or miles.' },
  { id: 'mobile', keys: ['mobile number', 'change number', 'add number', 'edit profile', 'profile photo'], answer: 'Go to Settings and tap Edit profile at the top. There you can add your 10-digit mobile number and a profile photo.' },
  { id: 'visit', keys: ['visit', 'site visit', 'see the property', 'schedule'], answer: 'Start a chat with the seller from the property and agree a time for a site visit. Visits can be rescheduled at most twice and not within 2 hours of the visit.' },
  { id: 'pmay', keys: ['pmay', 'pradhan mantri awas', 'awas yojana', 'housing subsidy', 'interest subsidy', 'first home subsidy'], answer: 'PMAY-Urban 2.0 gives an interest subsidy on a home loan to eligible buyers in the EWS, LIG and MIG groups. The official FAQ on pmaymis.gov.in lists the eligibility, the income groups and the subsidy limits, and it says the subsidy does not apply to the part of a loan above the set amount. Check your eligibility there before you apply for a loan.' },
  { id: 'homeloantax', keys: ['home loan tax', 'interest deduction', 'section 24', 'tax on home loan', 'loan tax benefit', 'principal repayment', 'section 80c'], answer: 'For a self-occupied house under the old tax regime, interest on a home loan can be claimed as a deduction up to Rs 2 lakh a year under section 24(b). Principal repayment can be claimed under section 80C, up to Rs 1.5 lakh a year in total with other 80C items. Tax rules change, so confirm with a tax adviser for your case.' },
  { id: 'gst', keys: ['gst', 'under construction', 'builder gst', 'gst on flat', 'gst on house', 'goods and services tax'], answer: 'GST on an under-construction home: affordable housing pays an effective 1% GST without input tax credit. Other under-construction residential flats pay 5% without input tax credit. A completed property, where the full price is paid after the completion certificate or first occupation, has no GST. Ask the builder to show the GST rate in the agreement.' },
  { id: 'maintenance', keys: ['maintenance', 'society charges', 'association dues', 'common expenses', 'maintenance dues', 'society dues', 'no dues'], answer: 'Maintenance and society charges pay for the common areas, and the association sets them under its bye-laws. Under the Andhra Pradesh Apartments Act 1987, a buyer of a flat is jointly liable with the seller for unpaid common expenses up to the sale. Ask the seller for a no-dues certificate from the association before you pay.' },
  { id: 'brokerage', keys: ['brokerage', 'broker commission', 'agent commission', 'broker fee', 'brokerage fee', 'brokerage charges'], answer: 'There is no fixed legal brokerage rate for property in India. The fee is agreed between you and the agent or broker. Agree the amount and who pays it in writing before you start, and ask for a receipt for every payment.' },
  { id: 'rent', keys: ['rent agreement', 'rental agreement', 'rent deposit', 'advance rent', 'rent increase', 'landlord', 'tenant', 'eviction', 'lease agreement'], answer: 'A rent agreement should be written and signed by both sides. A lease for more than one year must be registered under the Registration Act. In Telangana, the Buildings (Lease, Rent and Eviction) Control Act 1960 caps the advance at one month of rent once a fair rent has been fixed, and it sets rules for rent increases and eviction. Check the rules for your area before you sign.' },
  { id: 'firsttime', keys: ['first time buyer', 'first-time buyer', 'first home', 'steps to buy', 'buying process', 'how to buy a house', 'how to buy property', 'buy a house'], answer: 'Steps to buy a property: 1) check the title and get the Encumbrance Certificate; 2) check the approvals, and for a project check its RERA registration; 3) agree the price and sign an agreement to sell with a token amount; 4) arrange your loan; 5) register the sale deed at the sub-registrar office and pay stamp duty and the registration fee; 6) take possession and get the mutation done in your name. A lawyer can help with the title check.' },
  { id: 'nri', keys: ['nri', 'non-resident', 'overseas buyer', 'foreign buyer', 'nri buyer', 'nri property'], answer: 'NRIs can buy residential and commercial property in India. They cannot buy agricultural land, plantation property or farmhouses. Payments must come through approved banking channels, and the Andhra Pradesh Registration Department NRI FAQ on its website explains the rest of the rules.' },
  { id: 'rera', keys: ['rera registration', 'project registration', 'aprera', 'ap rera', 'telangana rera', 'tgrera', 'real estate regulatory'], answer: 'A RERA-registered project is listed on the regulator before it is sold to buyers. In Andhra Pradesh that is APRERA, and in Telangana it is TGRERA. Check the project\'s RERA number on the regulator\'s website before you pay any money.' },
  { id: 'tds', keys: ['tds on property', 'tds on flat', 'deduct tds', 'tax deducted at source', 'tds when buying', 'section 194-ia', '194ia'], answer: 'When a buyer pays Rs 50 lakh or more for a property, the buyer deducts 1% TDS under section 194-IA and pays it with Form 26QB. The base is the higher of the price and the stamp duty value. Under Rs 50 lakh, no TDS applies under this section.' },
];

const botSellerFaqs: BotFaq[] = [
  { id: 'add', keys: ['add property', 'new property', 'add listing', 'create listing', 'list property', 'post property', '~add'], answer: 'Open Properties and tap "Add property". Fill in the type, price, area, city and locality, add photos and the location, then save. A saved property stays a private draft until you publish it.' },
  { id: 'publish', keys: ['publish', 'unpublish', 'withdraw', 'live', 'visible to buyers', 'show to buyers'], answer: 'Open the property and tap "Publish listing", then confirm that you are authorized to advertise it. Only managers can publish. Editing a published listing sends it back for publication, and "Withdraw listing" hides it from buyers.' },
  { id: 'photos', keys: ['photo', 'photos', 'image', 'images', 'picture', 'pictures'], answer: 'Each listing can have 1 to 8 photos. Add them while editing the property. Photos are stored on Cloudinary, so they load quickly in the buyer app.' },
  { id: 'enquiries', keys: ['enquiry', 'enquiries', 'inquiry', 'chat', 'chats', 'buyer message', 'reply to buyer', 'accept', 'decline'], answer: 'Buyer messages are under Chats. Open one to reply, accept or decline the enquiry, set the stage and schedule the next follow-up. Buyers never see your full mobile number unless they choose to contact you.' },
  { id: 'documents', keys: ['document', 'documents', 'upload', 'encrypted', 'papers', 'document access'], answer: 'Upload private documents under Documents; they are stored encrypted. When a buyer asks to see the original documents for a property, open the property and allow access for 24 hours, 3 days or 7 days, or decline. You can revoke access at any time.' },
  { id: 'location', keys: ['location', 'gps', 'pin', 'map', 'coordinates'], answer: 'While editing a property, enter the coordinates or use GPS, then confirm the pin. Only confirmed pins are shown to buyers, together with nearby landmarks.' },
  { id: 'team', keys: ['team', 'agent', 'agents', 'invite', 'staff', 'member', 'role', 'roles', 'branch'], answer: 'Managers can invite team members as manager, agent or viewer. Invitations are bound to an email and expire after 72 hours. Agents only see the properties assigned to them.' },
  { id: 'reports', keys: ['report', 'reports', 'csv', 'export', 'download data', 'analytics'], answer: 'Open Reports to see your pipeline and inventory totals and the activity log. You can export them as CSV.' },
  { id: 'research', keys: ['research', 'crda', 'master plan', 'zoning', 'investment', 'scenario'], answer: 'Research has CRDA reference search and import, official legal portal links and investment scenarios where you can adjust price growth, rent, holding costs and selling costs.' },
  { id: 'password', keys: ['forgot password', 'reset password', 'password', 'otp', 'sms code', 'cannot login', 'cant login', 'sign in'], answer: 'On the sign-in screen tap "Forgot password?", enter your mobile number, type the SMS code you receive and choose a new password.' },
  { id: 'language', keys: ['language', 'telugu', 'hindi', 'dark mode', 'theme'], answer: 'Open Settings to change the language (English, Telugu or Hindi) and other preferences.' },
  { id: 'pricing', keys: ['what price', 'how much should', 'right price', 'price my', 'pricing', 'market price', 'market rate'], answer: 'Ask me for the average price of similar listings, for example "average price of plots in Guntur", and I will compare the published listings on iSmart Realty.' },
  { id: 'capitalgains', keys: ['capital gains', 'tax on sale', 'tax when i sell', 'profit on sale', 'sell house tax', 'section 54'], answer: 'If you sell a house or plot for more than you paid, the profit is a capital gain and is taxable. Section 54 can exempt the gain on a house if you buy or build a new residential house within the time limits set by the Act. The conditions are strict, so confirm the amount with a tax adviser before you sell.' },
  { id: 'sellerdocs', keys: ['documents to sell', 'selling documents', 'sell documents', 'papers to sell', 'documents for selling'], answer: 'To sell a property, have these ready: the title deed and earlier deeds, the Encumbrance Certificate, property tax receipts, the approved layout or building plan, and your ID. The buyer will check these before the sale deed is registered.' },
];

const botTypes: [string, RegExp][] = [
  ['Farm land', /\b(farm ?lands?|farms?|agricultural|agri land|acres?)\b/],
  ['Commercial', /\b(commercial|shops?|offices?|showrooms?|godowns?|warehouses?)\b/],
  ['Apartment', /\b(apartments?|flats?|condos?)\b/],
  ['House', /\b(houses?|villas?|independent|homes?|duplex)\b/],
  ['Plot', /\b(plots?|sites?|open land|land|layouts?)\b/],
];
const botNumberWords: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, single: 1, double: 2 };

// "50 lakhs", "50L", "1.2 cr", "15k", "25,00,000" → rupees.
function botAmount(number: string, unit = '') {
  const n = Number(number.replace(/,/g, ''));
  if (!Number.isFinite(n)) return undefined;
  const u = unit.toLowerCase();
  if (/^(cr|crs|crore|crores)$/.test(u)) return n * 1e7;
  if (/^(l|lac|lacs|lakh|lakhs|lk|lks)$/.test(u)) return n * 1e5;
  if (/^(k|thousand)$/.test(u)) return n * 1e3;
  return n >= 1000 ? n : undefined; // A bare small number is not a price.
}

function botPrices(message: string): Pick<BotQuery, 'minPrice' | 'maxPrice'> {
  const unit = '(cr|crs|crore|crores|l|lac|lacs|lakh|lakhs|lk|lks|k|thousand)?';
  const range = message.match(new RegExp(`(?:between|from)?\\s*₹?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${unit}\\s*(?:-|to|and)\\s*₹?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${unit}\\b`));
  if (range && (range[2] || range[4])) {
    const low = botAmount(range[1], range[2] || range[4]), high = botAmount(range[3], range[4] || range[2]);
    if (low && high) return { minPrice: Math.min(low, high), maxPrice: Math.max(low, high) };
  }
  const result: Pick<BotQuery, 'minPrice' | 'maxPrice'> = {};
  const pattern = new RegExp(`(under|below|less than|within|upto|up to|max|maximum|budget|around|about|above|over|more than|min|minimum|atleast|at least)?\\s*(?:of|is|rs\\.?|inr|₹)?\\s*₹?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${unit}\\b`, 'g');
  for (const m of message.matchAll(pattern)) {
    if (!m[3] && !m[1]) continue; // "2" in "2 bhk" or a year is not a price.
    const value = botAmount(m[2], m[3]);
    if (!value) continue;
    const word = m[1] || '';
    if (/above|over|more than|min|atleast|at least/.test(word)) result.minPrice = value;
    else if (/around|about/.test(word)) { result.minPrice = value * 0.8; result.maxPrice = value * 1.2; }
    else result.maxPrice = value;
  }
  return result;
}

function botWords(text: string) { return ` ${text.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()} `; }

// Reads the search wishes out of a message. Cities and localities come from the listings themselves, so new places work without code changes.
export function botParse(message: string, places: { cities: string[]; localities: string[] } = { cities: [], localities: [] }): BotQuery & { unknownPlace?: string } {
  const lower = message.toLowerCase(), padded = botWords(message);
  const query: BotQuery & { unknownPlace?: string } = {};
  const bhk = lower.match(/\b(\d|one|two|three|four|five|single|double)\s*-?\s*(bhk|bedrooms?|beds?|bed ?rooms?|rk)\b/);
  if (bhk) query.bedrooms = botNumberWords[bhk[1]] ?? Number(bhk[1]);
  for (const [type, pattern] of botTypes) if (pattern.test(lower)) { query.type = type; break; }
  if (/\b(rent|rental|lease|to let|tenant|monthly)\b/.test(lower)) query.purpose = 'Rent';
  else if (/\b(buy|sale|sell|purchase|own)\b/.test(lower)) query.purpose = 'Sale';
  const facing = lower.match(/\b(north[- ]?east|north[- ]?west|south[- ]?east|south[- ]?west|east|west|north|south)\s*(facing|face)\b/) || lower.match(/\bfacing\s*(north[- ]?east|north[- ]?west|south[- ]?east|south[- ]?west|east|west|north|south)\b/);
  if (facing) query.facing = facing[1].replace(/[- ]/, '-');
  Object.assign(query, botPrices(lower.replace(/\b\d\s*-?\s*(bhk|bedrooms?|beds?|rk)\b/g, ' ')));
  const longest = (list: string[]) => list.filter(Boolean).sort((a, b) => b.length - a.length).find(place => padded.includes(botWords(place)));
  query.locality = longest(places.localities);
  query.city = longest(places.cities);
  if (query.city && query.locality && query.city.toLowerCase() === query.locality.toLowerCase()) delete query.locality;
  if (!query.city && !query.locality) {
    const asked = lower.match(/\b(?:in|at|near|around)\s+([a-z][a-z .-]{2,30}?)(?=\s+(?:under|below|with|for|above|between|within|upto|less|more|around)\b|[,.?!]|$)/);
    const word = asked?.[1]?.trim();
    if (word && !/^(the|a|an|my|budget|rent|sale|lakhs?|crores?|east|west|north|south)$/.test(word)) query.unknownPlace = word;
  }
  for (const key of Object.keys(query) as (keyof typeof query)[]) if (query[key] === undefined) delete query[key];
  return query;
}

// The FAQ answers as facts for the AI backup.
export function botFaqFacts(role: BotRole) { return (role === 'seller' ? botSellerFaqs : botBuyerFaqs).map(faq => `- ${faq.answer}`).join('\n'); }

function botFaq(message: string, role: BotRole) {
  const padded = botWords(message);
  let best: BotFaq | undefined, bestScore = 0;
  for (const faq of role === 'seller' ? botSellerFaqs : botBuyerFaqs) {
    let score = 0;
    for (const key of faq.keys) {
      const weak = key.startsWith('~'), words = weak ? key.slice(1) : key;
      if (padded.includes(` ${words} `)) score += weak ? 0.5 : words.includes(' ') ? 2 : 1;
    }
    if (score > bestScore) { best = faq; bestScore = score; }
  }
  return best && { ...best, score: bestScore };
}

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

export function botReply(input: { message: string; role?: BotRole; lang?: BotLang; listings: BotListing[]; context?: BotQuery }): BotReply {
  const role: BotRole = input.role === 'seller' ? 'seller' : 'buyer';
  const original = input.message.trim().slice(0, 500);
  // A message typed in Telugu or Hindi script is answered in that language; otherwise in the app's language.
  const lang: BotLang = botDetectLang(original) || (input.lang === 'te' || input.lang === 'hi' ? input.lang : 'en');
  const copy = botCopy[lang], describe = (q: BotQuery) => botDescribe(q, lang), money = (v: number) => botMoney(v, lang);
  const { text: message, places: namedPlaces } = botNormalize(original);
  const lower = message.toLowerCase();
  const suggestions = copy.starters[role];
  let conversation = false;
  const done = (reply: string, extra: Partial<BotReply> = {}): BotReply => ({ reply, listings: [], total: 0, suggestions, ...(conversation ? { unknown: true } : {}), ...extra });
  if (!message || /^(start|help|menu)\b[\s!.]*$/i.test(message)) return done(copy.welcome[role]);
  const hello = botGreeting(lower, lang, role);
  if (hello) return done(hello);
  if (/^(thanks|thank you|thx|ok thanks|great|super|bye|goodbye)\b/i.test(message)) return done(copy.thanks);
  // General questions: small talk first, so "are you a human?" is not sent to customer care.
  const general = (reply: string, extra: Partial<BotReply> = {}) => ({ ...done(reply, extra), suggestions: botGeneralChips(lang) });
  const chat = botSmallTalk(lower, lang);
  if (chat) return general(chat);
  if (/\b(human|agent|person|support|customer care|complaint)\b/.test(lower) && !/\bagents?\b.*\b(invite|role|team)\b/.test(lower) && role === 'buyer') return done(copy.human);

  const cities = [...new Set(input.listings.map(l => l.city).filter(Boolean))], localities = [...new Set(input.listings.map(l => l.locality).filter(Boolean))];
  const parsed = botParse(message, { cities, localities });
  const { unknownPlace: askedPlace, ...found } = parsed;
  // A place named in Telugu or Hindi script that has no listings.
  const unknownPlace = askedPlace || (!found.city && !found.locality ? namedPlaces[0] : undefined);
  const hasCriteria = Object.keys(found).length > 0;
  const wantsStats = /\b(average|avg|mean|typical|market (price|rate)|price (of|for)|rates? (of|for|in|at)|cost of|going rate|price trends?|price check|per (sq|sqft|square|yard|acre))\b/.test(lower);
  const wantsSearch = /\b(find|show|search|list|looking|look for|want|need|any|available|options?|properties|property|listings?|buy|rent)\b/.test(lower);
  const faq = botFaq(message, role);
  const howTo = /^(how|where|what|can i|why|when|is it|do i|does)\b/.test(lower);

  // Calculators: "EMI for 40 lakhs at 8.5% for 20 years", "1 acre in sq yards". The EMI check comes before the search,
  // because "40 lakhs" would otherwise read as a budget.
  const emi = botEmi(lower, lang);
  if (emi) return general(emi, { topic: 'emi' });
  const converted = !wantsSearch || howTo ? botConvert(lower, lang) : undefined;
  if (converted) return general(converted, { topic: 'area' });

  // Real-estate terms ("what is RERA?"). A definition question, or a better match than any app FAQ, gets the general
  // answer; "how do I get an EC" stays with the app FAQ, and "approved plots in Guntur" stays a search.
  const { topic, score: topicScore } = botTopic(botWords(message));
  const definition = /^(what is|what s|whats|what are|what does|meaning of|define|explain|tell me about)\b/.test(lower) || /\b(meaning|means|stands for|full form)\b/.test(lower);
  // "Documents to verify before buying a flat" names a property type but asks for the checklist, not a search.
  const checklist = topic?.id === 'checklist' && topicScore >= 2 && !found.city && !found.locality && !wantsStats;
  if (topic && (checklist || ((definition || topicScore > (faq?.score || 0)) && (definition || botQuestionLike(lower) || !(hasCriteria || wantsStats || wantsSearch))))) return general(topic.id === 'checklist' ? botChecklist(found.type, lang, role) : topic.text[lang], { topic: topic.id });

  // A how-to question is answered from the FAQ, even if it mentions a property word like "plot".
  if (faq && (howTo || (!hasCriteria && !wantsStats && !wantsSearch))) return done(lang === 'en' ? faq.answer : botFaqAnswers[lang][`${role}.${faq.id}`] || faq.answer, { faq: faq.id });
  if (!hasCriteria && !wantsStats && !wantsSearch && !unknownPlace) return botQuestionLike(lower) ? general(botOffTopic(lang), { unknown: true }) : done(copy.unknown[role], { unknown: true });

  // A short follow-up such as "under 40 lakhs" refines the previous search; "new search" starts over.
  const fresh = /\b(new search|start over|reset|clear|instead)\b/.test(lower);
  const query: BotQuery = { ...(fresh ? {} : input.context || {}), ...found };
  if (found.city && !found.locality) delete query.locality;
  if (unknownPlace && !found.city && !found.locality) {
    const shown = cities.slice(0, 8).map(c => botPlaceName(c, lang));
    // "Is it wise to invest in real estate?" is a question, not a search for a place called "real estate".
    const notSearch = !hasCriteria && !wantsStats && !wantsSearch && botQuestionLike(lower);
    return done(copy.noPlace(botPlaceName(unknownPlace, lang), shown), { suggestions: shown.slice(0, 4).map(copy.placeChip), query: input.context, ...(notSearch ? { unknown: true } : {}) });
  }

  // "I feel nervous about my first home" mentions a house but is not a search. A longer message with no place, budget, BHK, facing or
  // search word is marked `unknown` so the AI backup can answer it; without the AI, the search result below is still shown.
  const precise = found.city || found.locality || found.bedrooms || found.minPrice || found.maxPrice || found.facing;
  const asksSearch = /\b(show|find|search|list|looking|look for|available|options?|properties|listings?|sale|rent)\b/.test(lower) || (!!found.type && /\b(want|need)\b/.test(lower));
  conversation = !precise && !wantsStats && !asksSearch && original.split(/\s+/).length > 4;

  const all = input.listings.filter(l => botMatches(l, query));
  if (wantsStats) {
    const priced = all.filter(l => Number.isFinite(l.price) && l.price > 0);
    if (!priced.length) return done(copy.noCompare(describe(query)), { query });
    const prices = priced.map(l => l.price).sort((a, b) => a - b);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    const units = new Set(priced.map(l => l.unit)), unit = units.size === 1 ? [...units][0] : '';
    const perUnit = unit ? priced.filter(l => l.area > 0).map(l => l.price / l.area) : [];
    const rate = perUnit.length ? money(perUnit.reduce((a, b) => a + b, 0) / perUnit.length) : '';
    return done(copy.stats(priced.length, describe(query), money(avg), money(prices[0]), money(prices[prices.length - 1]), rate, unit), { listings: priced.slice(0, 3), total: priced.length, query, stats: botStatsOf(priced) });
  }

  if (all.length) {
    const shown = all.slice(0, 5);
    return done(copy.found(all.length, describe(query), shown.length), { listings: shown, total: all.length, suggestions: botRefinements(query, lang), query, stats: botStatsOf(all) });
  }
  // Nothing matched exactly: loosen the least important wish first and say what was loosened.
  const loosen: (keyof typeof copy.labels)[] = ['facing', 'locality', 'bedrooms', 'minPrice', 'maxPrice', 'purpose', 'type'];
  const relaxed: BotQuery = { ...query }, dropped: string[] = [];
  for (const key of loosen) {
    if (relaxed[key] === undefined) continue;
    delete relaxed[key]; dropped.push(copy.labels[key]);
    const near = input.listings.filter(l => botMatches(l, relaxed));
    if (near.length) return done(copy.loosened(describe(query), dropped, near.length, describe(relaxed)), { listings: near.slice(0, 5), total: near.length, suggestions: botRefinements(relaxed, lang), query, stats: botStatsOf(near) });
  }
  return done(input.listings.length ? copy.none(describe(query)) : copy.empty, { query });
}

function botRefinements(q: BotQuery, lang: BotLang) {
  const chips = botCopy[lang].chips, out: string[] = [];
  if (!q.maxPrice) out.push(chips.under50);
  if (!q.bedrooms && (!q.type || q.type === 'Apartment' || q.type === 'House')) out.push(chips.bhk2);
  if (!q.purpose) out.push(chips.rent);
  out.push(chips.average, chips.fresh);
  return out.slice(0, 4);
}
