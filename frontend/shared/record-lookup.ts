// Four single-record checks on the Legal page (backend/src/lib/record-lookup.ts), and how both apps word the answers.
// Every text below is a translation key; {name} parts are filled in by the app.
import type { LegalSection, LegalText } from './legal-report';

export type LookupKind = 'agent' | 'building' | 'tax' | 'society';
export type LookupEntry = {
  name?: string; type?: string; place?: string; status?: string; date?: string; validTo?: string; expired?: boolean;
  tax?: number; dues?: number; flats?: number;
};
export type LookupAnswer = { kind: LookupKind; number: string; state: string; place?: string; entries: LookupEntry[]; fetchedAt?: string; source: string };
export type LookupSection = LegalSection & { lines: LegalText[] };

export const lookupKinds: { kind: LookupKind; label: string; field: string; example: string }[] = [
  { kind: 'agent', label: 'RERA agent', field: 'Agent RERA number', example: 'A06102600327' },
  { kind: 'building', label: 'Building plan approval', field: 'Permit or file number', example: 'VIJA/SOUTH/B/110926/3267984' },
  { kind: 'tax', label: 'City property tax', field: 'Property tax number (PTIN or assessment number)', example: '1073101792' },
  { kind: 'society', label: 'Housing societies', field: 'City or town', example: 'Vijayawada' },
];

const lookupMoney = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const lookupJoined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

export function lookupSection(a: LookupAnswer): LookupSection {
  const title = lookupKinds.find(x => x.kind === a.kind)!.label, values = { number: a.number, state: a.state }, e = a.entries, lines: LegalText[] = [];
  const answer = (tone: LegalSection['tone'], text: string, extra: LegalText['values'] = {}, items: string[] = []): LookupSection => ({ key: a.kind, title, tone, summary: { text, values: { ...values, ...extra } }, items: items.filter(Boolean), lines });
  if (a.kind === 'agent') {
    if (!e.length) return answer('warn', 'Agent number {number} was not found in the {state} RERA register. Ask the agent for the RERA certificate.');
    if (e[0].date) lines.push({ text: 'Registered on {date}', values: { date: e[0].date } });
    if (e[0].validTo) lines.push({ text: 'Valid until {date}', values: { date: e[0].validTo } });
    const items = [lookupJoined(e[0].name, e[0].place, e[0].status)];
    return e[0].expired ? answer('warn', 'This agent was registered, but the registration has expired. Ask for the renewed certificate.', {}, items) : answer('clear', 'This agent is in the {state} RERA register.', {}, items);
  }
  if (a.kind === 'building') {
    if (!e.length) return answer('info', 'No building plan was found for {number}. Many towns are not covered, so check with the municipality.');
    const refused = e.some(x => /reject|refus|revok|cancel|not approved/i.test(x.status || ''));
    return answer(refused ? 'warn' : 'info', refused ? 'A record was found, but it was refused or cancelled. Check with the municipality.' : 'A record was found. Check that the status, place and type match this building.', {}, e.map(x => lookupJoined(x.status, x.type, x.place, x.date)));
  }
  if (a.kind === 'tax') {
    if (!e.length) return answer('info', 'No tax record was found for {number}. Only some cities are covered.');
    const dues = e.some(x => (x.dues || 0) > 0);
    for (const x of e) {
      if (x.tax !== undefined) lines.push({ text: '{place}: yearly tax {amount}', values: { place: x.place || '', amount: lookupMoney(x.tax) } });
      if (x.dues !== undefined) lines.push({ text: '{place}: unpaid dues {amount}', values: { place: x.place || '', amount: lookupMoney(x.dues) } });
    }
    // The same number can belong to different properties in two cities, so every amount names its city.
    if (e.length > 1) lines.push({ text: 'This number is used in more than one city. Look only at the city of this property.' });
    if (e.some(x => x.dues === undefined)) lines.push({ text: 'Unpaid dues are not published. Ask for the latest tax receipt.' });
    return answer(dues ? 'warn' : 'info', dues ? 'Unpaid property tax is listed. Ask the seller to clear it before you pay.' : 'A tax record was found. It is not proof of ownership.', {}, e.map(x => lookupJoined(x.place, x.type, x.date)));
  }
  if (!a.place) return answer('info', 'No records were found for the city {number} in {state}. Check the spelling.');
  if (!e.length) return answer('info', 'No housing society is listed for {place}.', { place: a.place });
  for (const x of e) lines.push({ text: '{name}: {count} flats on record', values: { name: x.name || '', count: x.flats || 0 } });
  return answer('info', 'Housing societies named in the tax records of {place}. The list is not complete.', { place: a.place });
}
