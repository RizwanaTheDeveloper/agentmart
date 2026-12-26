// One court case by its CNR number (backend/src/lib/ecourts.ts), and how both apps read it.
// Names of parties, advocates and judges are not part of it.
export type CourtCase = {
  cnr: string; court?: string; district?: string; state?: string; type?: string; status?: string; outcome?: string; purpose?: string;
  filed?: string; registered?: string; nextHearing?: string; decided?: string;
  hearings: { date: string; purpose?: string }[]; orders: number; fetchedAt?: string; source: string;
};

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
