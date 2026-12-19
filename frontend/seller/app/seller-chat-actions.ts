// Airaa's property actions in Seller Studio: a risk check and the area rate for one listing, with the same per-listing
// government-record calls as the buyer property page (/api/buyer/register/*). The server keeps each answer, so a paid lookup is shared
// by everyone who asks about the same listing. The land record (owner names, court cases, loans) stays on the buyer page, for signed-in buyers.
export type CheckPoint = { level: 'ok' | 'warn' | 'info'; text: string };
type Lang = 'en' | 'te' | 'hi';

const words: Record<Lang, Record<string, string>> = {
  en: {
    off: 'Government record checks are not available right now. Check the RERA registration, the EC and the original documents yourself.',
    reraOk: 'RERA {number} is registered{name}{status}.',
    reraMissing: 'RERA {number} was not found in the {state} RERA register. Check the number in the listing.',
    reraNone: 'No RERA number is given in this listing. New apartments and layout plots usually need one.',
    restricted: 'Survey no. {survey} matches a government restricted list. It should be confirmed with the sub-registrar office before any sale.',
    notRestricted: 'Survey no. {survey} is not on the restricted land list for {village}.',
    noVillage: "The listing's village could not be matched, so the restricted land list was not checked.",
    noSurvey: 'No survey number is given in this listing, so the land records could not be checked. Buyers will ask for it.',
    failed: 'This check could not be done: {reason}',
    land: 'Signed-in buyers can also see the land record (court cases and loans) on the buyer property page.',
    note: 'These are government records, not proof of title. The EC and the original documents are still needed before a sale.',
    asks: 'This listing asks {price}', per: ', about {rate} per {unit}', rateIn: 'Government land rate in {place}:',
    noRate: 'No government land rate was found for this area.', rateNote: 'The government rate is the minimum for stamp duty. Market prices are usually higher.',
    gone: 'This property is no longer listed. Ask me to search again.', intro: 'Here is what the records say about "{title}":',
  },
  te: {
    off: 'ప్రభుత్వ రికార్డుల తనిఖీ ప్రస్తుతం అందుబాటులో లేదు. రెరా రిజిస్ట్రేషన్, ఈసీ, అసలు పత్రాలను మీరే చూడండి.',
    reraOk: 'రెరా {number} రిజిస్టర్ అయింది{name}{status}.',
    reraMissing: 'రెరా {number} {state} రెరా రిజిస్టర్‌లో కనిపించలేదు. లిస్టింగ్‌లోని నంబర్‌ను సరిచూడండి.',
    reraNone: 'ఈ లిస్టింగ్‌లో రెరా నంబర్ లేదు. కొత్త అపార్ట్‌మెంట్లు, లేఅవుట్ ప్లాట్లకు సాధారణంగా అది అవసరం.',
    restricted: 'సర్వే నం. {survey} ప్రభుత్వ నిషేధిత జాబితాలో ఉంది. అమ్మకానికి ముందు సబ్-రిజిస్ట్రార్ ఆఫీసులో నిర్ధారించుకోవాలి.',
    notRestricted: 'సర్వే నం. {survey} {village} నిషేధిత భూముల జాబితాలో లేదు.',
    noVillage: 'లిస్టింగ్ గ్రామం సరిపోలలేదు, కాబట్టి నిషేధిత భూముల జాబితా చూడలేదు.',
    noSurvey: 'ఈ లిస్టింగ్‌లో సర్వే నంబర్ లేదు, కాబట్టి భూ రికార్డులు చూడలేకపోయాం. కొనుగోలుదారులు దాన్ని అడుగుతారు.',
    failed: 'ఈ తనిఖీ చేయలేకపోయాం: {reason}',
    land: 'సైన్ ఇన్ అయిన కొనుగోలుదారులు కొనుగోలుదారు ఆస్తి పేజీలో భూ రికార్డు (కోర్టు కేసులు, రుణాలు) కూడా చూడగలరు.',
    note: 'ఇవి ప్రభుత్వ రికార్డులు, యాజమాన్య రుజువు కాదు. అమ్మకానికి ముందు ఈసీ, అసలు పత్రాలు అవసరం.',
    asks: 'ఈ లిస్టింగ్ ధర {price}', per: ', సుమారు ఒక్కో {unit}కు {rate}', rateIn: '{place}లో ప్రభుత్వ భూమి ధర:',
    noRate: 'ఈ ప్రాంతానికి ప్రభుత్వ భూమి ధర దొరకలేదు.', rateNote: 'ప్రభుత్వ ధర స్టాంప్ డ్యూటీకి కనీస ధర. మార్కెట్ ధరలు సాధారణంగా ఎక్కువ.',
    gone: 'ఈ ఆస్తి ఇప్పుడు లిస్ట్‌లో లేదు. మళ్లీ వెతకమని అడగండి.', intro: '"{title}" గురించి రికార్డులు చెప్పేది:',
  },
  hi: {
    off: 'सरकारी रिकॉर्ड की जाँच अभी उपलब्ध नहीं है। रेरा रजिस्ट्रेशन, ईसी और मूल दस्तावेज़ ख़ुद जाँचें।',
    reraOk: 'रेरा {number} रजिस्टर्ड है{name}{status}।',
    reraMissing: 'रेरा {number} {state} रेरा रजिस्टर में नहीं मिला। लिस्टिंग में नंबर जाँचें।',
    reraNone: 'इस लिस्टिंग में रेरा नंबर नहीं है। नए अपार्टमेंट और लेआउट प्लॉट के लिए आमतौर पर यह ज़रूरी होता है।',
    restricted: 'सर्वे नं. {survey} सरकारी प्रतिबंधित सूची में है। बिक्री से पहले सब-रजिस्ट्रार ऑफिस से पुष्टि करनी चाहिए।',
    notRestricted: 'सर्वे नं. {survey} {village} की प्रतिबंधित ज़मीन की सूची में नहीं है।',
    noVillage: 'लिस्टिंग का गाँव नहीं मिला, इसलिए प्रतिबंधित ज़मीन की सूची नहीं जाँची गई।',
    noSurvey: 'इस लिस्टिंग में सर्वे नंबर नहीं है, इसलिए भूमि रिकॉर्ड नहीं जाँचे जा सके। खरीदार इसे माँगेंगे।',
    failed: 'यह जाँच नहीं हो सकी: {reason}',
    land: 'साइन-इन किए खरीदार, खरीदार प्रॉपर्टी पेज पर भूमि रिकॉर्ड (कोर्ट केस और कर्ज़) भी देख सकते हैं।',
    note: 'ये सरकारी रिकॉर्ड हैं, मालिकाना हक़ का सबूत नहीं। बिक्री से पहले ईसी और मूल दस्तावेज़ फिर भी ज़रूरी हैं।',
    asks: 'इस लिस्टिंग की कीमत {price} है', per: ', लगभग {rate} प्रति {unit}', rateIn: '{place} में सरकारी ज़मीन दर:',
    noRate: 'इस इलाके की सरकारी ज़मीन दर नहीं मिली।', rateNote: 'सरकारी दर स्टांप ड्यूटी के लिए न्यूनतम है। बाज़ार कीमतें आमतौर पर ज़्यादा होती हैं।',
    gone: 'यह प्रॉपर्टी अब लिस्ट में नहीं है। फिर से खोजने को कहें।', intro: '"{title}" के बारे में रिकॉर्ड यह कहते हैं:',
  },
};

export function chatWord(lang: Lang, key: string, values: Record<string, string | number> = {}) {
  return (words[lang][key] ?? words.en[key] ?? key).replace(/\{(\w+)\}/g, (m, name: string) => name in values ? String(values[name]) : m);
}

const money = (v: number) => v >= 1e7 ? `₹${+(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${+(v / 1e5).toFixed(2)} L` : `₹${Math.round(v).toLocaleString('en-IN')}`;

// A 404 here is an answer (no RERA number, no survey number), not a failure.
async function get<T>(path: string): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  try {
    const r = await fetch('/api/buyer/' + path, { headers: { accept: 'application/json' } });
    const body = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data: body as T } : { ok: false, status: r.status, error: String(body?.error || r.statusText) };
  } catch (e) { return { ok: false, status: 0, error: e instanceof Error ? e.message : 'offline' }; }
}
let enabled: Promise<boolean> | null = null;
const registerOn = () => (enabled ??= get<{ enabled: boolean }>('register/status').then(r => r.ok && r.data.enabled === true).then(on => { if (!on) enabled = null; return on; }));

type Rera = { regNo: string; state: string; project: null | { name?: string; status?: string } };
type Restricted = { survey: string; village: string | null; entries: unknown[] };
type Rates = { place: string | null; rates: { use: string; zone?: string; locality?: string; rate?: number; median?: number; per?: string; year?: string }[] };

export async function sellerRiskCheck(id: string, lang: Lang): Promise<CheckPoint[]> {
  const w = (key: string, values?: Record<string, string | number>) => chatWord(lang, key, values);
  if (!(await registerOn())) return [{ level: 'info', text: w('off') }];
  const q = 'id=' + encodeURIComponent(id), points: CheckPoint[] = [];
  const [rera, restricted] = await Promise.all([get<Rera>('register/rera?' + q), get<Restricted>('register/restricted?' + q)]);
  if (rera.ok) points.push(rera.data.project
    ? { level: 'ok', text: w('reraOk', { number: rera.data.regNo, name: rera.data.project.name ? ` (${rera.data.project.name})` : '', status: rera.data.project.status ? `, ${rera.data.project.status}` : '' }) }
    : { level: 'warn', text: w('reraMissing', { number: rera.data.regNo, state: rera.data.state }) });
  else points.push(rera.status === 404 && /rera/i.test(rera.error) ? { level: 'info', text: w('reraNone') } : { level: 'info', text: w('failed', { reason: rera.error }) });
  if (restricted.ok) {
    const r = restricted.data;
    points.push(r.entries.length ? { level: 'warn', text: w('restricted', { survey: r.survey }) } : r.village ? { level: 'ok', text: w('notRestricted', { survey: r.survey, village: r.village }) } : { level: 'info', text: w('noVillage') });
  } else points.push(restricted.status === 404 && /survey/i.test(restricted.error) ? { level: 'warn', text: w('noSurvey') } : { level: 'info', text: w('failed', { reason: restricted.error }) });
  points.push({ level: 'info', text: w('land') }, { level: 'info', text: w('note') });
  return points;
}

export async function sellerAreaRate(p: { id: string; price: number; area: number; unit: string; city: string }, lang: Lang): Promise<string> {
  const w = (key: string, values?: Record<string, string | number>) => chatWord(lang, key, values);
  const own = w('asks', { price: money(p.price) }) + (p.area > 0 ? w('per', { rate: money(p.price / p.area), unit: p.unit }) : '') + '.';
  if (!(await registerOn())) return own;
  const r = await get<Rates>('register/rates?id=' + encodeURIComponent(p.id));
  if (!r.ok) return `${own}\n\n${w('failed', { reason: r.error })}`;
  const list = r.data.rates.filter(x => x.rate || x.median).slice(0, 3);
  if (!list.length) return `${own}\n\n${w('noRate')}`;
  const lines = list.map(x => `• ${[x.use, x.zone || x.locality].filter(Boolean).join(' · ')}: ${money(x.rate || x.median!)}${x.per ? ` / ${x.per}` : ''}${x.year ? ` (${x.year})` : ''}`);
  return `${own}\n\n${w('rateIn', { place: r.data.place || p.city })}\n${lines.join('\n')}\n\n${w('rateNote')}`;
}
