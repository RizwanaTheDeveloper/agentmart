// One court case by its CNR number (backend/src/lib/ecourts.ts), and how both apps read it.
// Names of parties, advocates and judges are not part of it.
export type CourtCase = {
  cnr: string; court?: string; district?: string; state?: string; type?: string; status?: string; outcome?: string; purpose?: string;
  filed?: string; registered?: string; nextHearing?: string; decided?: string;
  hearings: { date: string; purpose?: string }[]; orders: number; fetchedAt?: string; source: string;
};

// What cases can be searched by. Names are never part of the answer.
export const courtSearchKinds = [
  { value: 'party', label: 'Party name', example: 'Name of a person or company' },
  { value: 'advocate', label: 'Advocate', example: 'Name of the advocate' },
  { value: 'judge', label: 'Judge', example: 'Name of the judge' },
  { value: 'act', label: 'Act or section', example: 'Transfer of Property Act' },
  { value: 'text', label: 'General text', example: 'Words to look for' },
] as const;
export type CourtSearchKind = typeof courtSearchKinds[number]['value'];
export type CourtMatch = { cnr: string; court?: string; type?: string; status?: string; filed?: string; nextHearing?: string };
export type CourtSearch = { total: number; cases: CourtMatch[]; fetchedAt?: string };

// A CNR is 4 letters and 12 digits, often printed with spaces or hyphens. Anything else gives ''.
export const courtCnr = (value: string) => {
  const cnr = value.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z]{4}\d{12}$/.test(cnr) ? cnr : '';
};

// The lines of a case in the order both apps show them; labels are translation keys.
export const courtCaseLines = (c: CourtCase) => ([
  ['Status', c.status], ['Next hearing', c.nextHearing], ['Listed for', c.purpose], ['Outcome', c.outcome], ['Decided on', c.decided],
  ['Court', c.court], ['Place', [c.district, c.state].filter(Boolean).join(', ')], ['Case type', c.type],
  ['Filed on', c.filed], ['Registered on', c.registered], ['Orders on record', c.orders ? String(c.orders) : ''],
] as [string, string | undefined][]).filter((x): x is [string, string] => !!x[1]);

export const courtCaseNote = 'This comes from eCourtsIndia, a private service, and can be out of date. Confirm dates on the official eCourts site or with your lawyer.';
