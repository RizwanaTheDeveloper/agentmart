// The legal check of a plot (backend/src/lib/legal-check.ts), and how both apps word it.
// Every text below is a translation key; {name} parts are filled in by the app.
export type LegalRestriction = { kind: string; reference?: string; authority?: string; surveys?: string; date?: string };
export type LegalCase = { court?: string; status?: string; date?: string };
export type LegalEntry = { title: string; date?: string };
export type LegalRate = { use: string; rate?: number; low?: number; high?: number; per?: string; year?: string };
export type LegalReport = {
  village: string; mandal?: string; district?: string; state: string; survey?: string;
  plotFound?: boolean; area?: string; landClass?: string;
  restricted: LegalRestriction[]; villageRestricted: number;
  acquisitions: LegalEntry[]; villageAcquisitions: number;
  planning: string[]; courtCases: LegalCase[]; revenueCases: LegalCase[];
  deeds: LegalEntry[]; mutations: LegalEntry[]; charges: LegalEntry[]; rates: LegalRate[];
  rera?: { regNo: string; found: boolean; name?: string; promoter?: string; status?: string; builderCases: number; orders: number };
  url?: string; fetchedAt?: string; source: string;
};
export type LegalChoice = { lgd: number; name: string; mandal?: string; district?: string };
export type LegalAnswer = { report?: LegalReport; choices?: LegalChoice[] };

export type LegalText = { text: string; values?: Record<string, string | number> };
export type LegalSection = { key: string; title: string; tone: 'warn' | 'clear' | 'info'; summary: LegalText; items: string[] };

const kinds: Record<string, string> = { prohibited_22a: 'Section 22A prohibited list', prohibited_registration: 'Prohibited for registration', forest: 'Forest land', eco_sensitive: 'Eco-sensitive zone', crz: 'Coastal zone (CRZ)', sez: 'Special economic zone' };
export const restrictionName = (kind: string) => kinds[kind] || (kind.charAt(0).toUpperCase() + kind.slice(1)).replace(/_/g, ' ');
const rupees = (n?: number) => n === undefined ? '' : '₹' + Math.round(n).toLocaleString('en-IN');
const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

export function legalSections(r: LegalReport): LegalSection[] {
  const out: LegalSection[] = [], survey = r.survey || '';
  const add = (key: string, title: string, tone: LegalSection['tone'], summary: LegalText, items: string[] = []) => out.push({ key, title, tone, summary, items });

  if (survey && r.restricted.length) add('restricted', 'Restricted land', 'warn', { text: 'Survey no. {survey} matches a government restricted list. Do not pay anything until the sub-registrar office confirms it can be sold.', values: { survey } },
    r.restricted.map(x => joined(restrictionName(x.kind), x.surveys && `${x.surveys}`, x.authority, x.reference, x.date)));
  else if (survey || !r.villageRestricted) add('restricted', 'Restricted land', r.villageRestricted ? 'info' : 'clear', r.villageRestricted
    ? { text: 'Survey no. {survey} was not found in the {count} restricted entries for this village. Confirm with the sub-registrar office.', values: { survey, count: r.villageRestricted } }
    : { text: 'No restricted land is listed for this village in this service. Some states are not fully covered.' });
  else add('restricted', 'Restricted land', 'info', { text: 'This village has {count} restricted entries. Add a survey number to check one plot.', values: { count: r.villageRestricted } });

  if (r.acquisitions.length) add('acquisition', 'Land acquisition', 'warn', { text: 'A government land acquisition notice names this survey number.' }, r.acquisitions.map(x => joined(x.title, x.date)));
  else add('acquisition', 'Land acquisition', r.villageAcquisitions ? 'info' : 'clear', r.villageAcquisitions
    ? { text: '{count} land acquisition notices name this village. Check whether they cover this plot.', values: { count: r.villageAcquisitions } } : { text: 'No land acquisition notice was found.' });

  if (survey && !r.plotFound) add('plot', 'Plot record', 'info', { text: 'No plot record was found for survey no. {survey}. Check the number, or search the official portal.', values: { survey } });
  if (r.plotFound) {
    add('plot', 'Plot record', 'info', { text: 'A plot record was found.' }, [r.area, r.landClass].filter((x): x is string => !!x));
    if (r.planning.length) add('planning', 'Master plan', 'info', { text: 'The plan shows this use for the plot.' }, r.planning);
    const cases = [...r.courtCases, ...r.revenueCases];
    add('cases', 'Court cases', cases.length ? 'warn' : 'clear', cases.length ? { text: '{count} court cases are linked to this plot.', values: { count: cases.length } } : { text: 'No court case is linked to this plot in this service.' }, cases.map(x => joined(x.court, x.status, x.date)));
    if (r.charges.length) add('charges', 'Loans and charges', 'warn', { text: '{count} loans or charges are recorded on this plot.', values: { count: r.charges.length } }, r.charges.map(x => joined(x.title, x.date)));
    const history = [...r.deeds, ...r.mutations];
    if (history.length) add('history', 'Deeds and mutations', 'info', { text: '{count} past deeds and ownership changes are recorded.', values: { count: history.length } }, history.map(x => joined(x.title, x.date)));
  }
  if (r.rera) {
    const trouble = r.rera.builderCases + r.rera.orders;
    if (!r.rera.found) add('rera', 'RERA project', 'warn', { text: 'RERA number {number} was not found in {state}.', values: { number: r.rera.regNo, state: r.state } });
    else add('rera', 'RERA project', trouble ? 'warn' : 'clear', trouble ? { text: 'The project is registered. Its builder has {cases} court cases and {orders} RERA complaints or orders listed.', values: { cases: r.rera.builderCases, orders: r.rera.orders } } : { text: 'The project is registered. No court case or RERA complaint is listed for it.' }, [joined(r.rera.name, r.rera.promoter, r.rera.status)].filter(Boolean));
  }
  if (r.rates.length) add('rates', 'Government land rate', 'info', { text: 'Used for stamp duty. It is not the selling price.' }, r.rates.map(x => joined(x.use, (x.rate !== undefined ? rupees(x.rate) : `${rupees(x.low)} – ${rupees(x.high)}`) + (x.per ? ` / ${x.per}` : ''), x.year)));
  return out;
}
export const legalDisclaimer = 'This is a first check, not legal advice or proof of title. Records can be missing or out of date. Before you pay, check the original documents and the encumbrance certificate with a lawyer and the sub-registrar office.';
