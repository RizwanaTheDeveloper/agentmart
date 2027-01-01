// One court case by its CNR number (backend/src/lib/ecourts.ts), and how both apps read it.
// It carries people's names (the two sides, their advocates and the judge), so it is only for signed-in people.
export type CourtCase = {
  cnr: string; court?: string; district?: string; state?: string; type?: string; status?: string; outcome?: string; purpose?: string;
  filed?: string; registered?: string; nextHearing?: string; decided?: string;
  petitioners?: string[]; respondents?: string[]; caseNumber?: string; filingNumber?: string; registrationNumber?: string; acts?: string; firstHearing?: string;
  petitionerAdvocates?: string[]; respondentAdvocates?: string[]; judges?: string[]; courtNo?: string; category?: string; contested?: string; fir?: string;
  lastHearing?: string; days?: string; applications?: string; linked?: string[];
  orderList?: { date?: string; type: string }[];
  // `note` is what the court recorded on that day.
  hearings: { date: string; purpose?: string; note?: string }[]; orders: number; fetchedAt?: string; source: string;
};

// What cases can be searched by.
export const courtSearchKinds = [
  { value: 'party', label: 'Party name', example: 'Name of a person or company' },
  { value: 'advocate', label: 'Advocate', example: 'Name of the advocate' },
  { value: 'judge', label: 'Judge', example: 'Name of the judge' },
  { value: 'act', label: 'Act or section', example: 'Transfer of Property Act' },
  { value: 'text', label: 'General text', example: 'Words to look for' },
] as const;
export type CourtSearchKind = typeof courtSearchKinds[number]['value'];
export type CourtMatch = { cnr: string; court?: string; type?: string; status?: string; filed?: string; nextHearing?: string;
  petitioners?: string[]; respondents?: string[]; petitionerAdvocates?: string[]; respondentAdvocates?: string[]; judges?: string[]; acts?: string; category?: string; registrationNumber?: string; registered?: string; decided?: string };
export type CourtSearch = { total: number; cases: CourtMatch[]; fetchedAt?: string };

// A CNR is 4 letters and 12 digits, often printed with spaces or hyphens. Anything else gives ''.
export const courtCnr = (value: string) => {
  const cnr = value.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z]{4}\d{12}$/.test(cnr) ? cnr : '';
};

// The lines of a case in the order both apps show them; labels are translation keys.
export const courtCaseLines = (c: CourtCase) => ([
  ['Petitioner (filed the case)', c.petitioners?.join(', ')], ['Respondent (other side)', c.respondents?.join(', ')],
  ['Status', c.status], ['Next hearing', c.nextHearing], ['Listed for', c.purpose], ['Outcome', c.outcome], ['Decided on', c.decided], ['Contested status', c.contested],
  ['Court', c.court], ['Court room number', c.courtNo], ['Judge', c.judges?.join(', ')], ['Place', [c.district, c.state].filter(Boolean).join(', ')], ['Case type', c.type], ['Case category', c.category],
  ['Acts and sections', c.acts], ['Case number', c.caseNumber], ['Filing number', c.filingNumber], ['Registration number', c.registrationNumber], ['Police case (FIR)', c.fir],
  ['Petitioner’s advocate', c.petitionerAdvocates?.join(', ')], ['Respondent’s advocate', c.respondentAdvocates?.join(', ')],
  ['Filed on', c.filed], ['Registered on', c.registered], ['First hearing', c.firstHearing], ['Last hearing', c.lastHearing], ['Days in court', c.days],
  ['Interim applications', c.applications], ['Linked cases', c.linked?.join(', ')], ['Orders on record', c.orders ? String(c.orders) : ''],
] as [string, string | undefined][]).filter((x): x is [string, string] => !!x[1]);

// The lines of a search result, below its title. The two sides are the title.
export const courtMatchTitle = (c: CourtMatch) => [c.petitioners?.join(', '), c.respondents?.join(', ')].filter(Boolean).join(' vs ');
export const courtMatchLines = (c: CourtMatch) => ([
  ['Court', c.court], ['Next hearing', c.nextHearing], ['Decided on', c.decided], ['Judge', c.judges?.join(', ')], ['Case category', c.category], ['Acts and sections', c.acts],
  ['Registration number', c.registrationNumber], ['Petitioner’s advocate', c.petitionerAdvocates?.join(', ')], ['Respondent’s advocate', c.respondentAdvocates?.join(', ')],
  ['Filed on', c.filed], ['Registered on', c.registered],
] as [string, string | undefined][]).filter((x): x is [string, string] => !!x[1]);

export const courtHasNames = (c: CourtCase) => !!(c.petitioners?.length || c.respondents?.length);
export const courtNameNote = 'A person with the same name may not be the seller. Check the case papers.';
export const courtCaseNote = 'This comes from eCourtsIndia, a private service, and can be out of date. Confirm dates on the official eCourts site or with your lawyer.';
