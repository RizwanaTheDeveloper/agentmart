// Reference material for Airaa's AI answers about property law, registration, tax and government procedure in India.
// Two kinds of material are searched together:
//   1. Official law text, split into sections by scripts/build-knowledge.mjs (chatbot-knowledge-data.ts, generated).
//      RERA Act 2016, Registration Act 1908 and Transfer of Property Act 1882.
//   2. Short summaries (botKnowledge below) for topics whose official text is not in the repo yet. They are marked
//      verified: false. Check them against the official texts before relying on them.
// The AI is told to answer law, registration, tax and government questions only from these excerpts, to name the source,
// and to say so when they do not answer the question. Keywords are matched as whole words or phrases.
import { botKnowledgeChunks } from './chatbot-knowledge-data';

export type BotKnowledge = { id: string; source: string; url?: string; keywords: string[]; text: string; verified: boolean };

export const botKnowledge: BotKnowledge[] = [
  {
    id: 'stamp-duty',
    source: 'State stamp duty and registration fee rules',
    keywords: ['stamp duty', 'stamp', 'registration fee', 'fees', 'circle rate', 'guideline value', 'market value', 'e-stamp', 'estamp'],
    text: 'Stamp duty and registration fees are set by each state. They are usually a percentage of the higher of the sale price and the government guideline (circle) value of the property. They can be paid online through the state registration or e-stamping portal. Rates change, so check the current rate on the official state registration website before paying. Andhra Pradesh and Telangana each have their own rules.',
    verified: false,
  },
  {
    id: 'mutation-records',
    source: 'Land records and mutation (DILRMP, Meebhoomi, Dharani)',
    url: 'https://dilrmp.gov.in',
    keywords: ['mutation', 'khata', 'patta', 'pahani', 'record of rights', 'land record', 'land records', 'revenue record', 'title', 'dharani', 'meebhoomi', 'dilrmp'],
    text: 'Mutation is the update of the new owner\'s name in the government land (revenue) records after a sale. It is separate from registration and is applied for after the sale deed is registered. In Andhra Pradesh, the Meebhoomi portal provides land records such as Adangal and 1-B. In Telangana, the Dharani portal provides land records and mutation services. Check each portal for the mutation process.',
    verified: false,
  },
  {
    id: 'restricted-land',
    source: 'Andhra Pradesh Registration Act, Section 22(A)',
    keywords: ['22a', '22 a', 'restricted', 'prohibited', 'assigned land', 'endowment', 'wakf', 'waqf', 'forest', 'government land', 'banned'],
    text: 'Section 22(A) of the Andhra Pradesh Registration Act lets the government bar registration of certain property classes, such as assigned government land and some endowment land. The lists are maintained by the state and have been changed in recent years, so check the current list with the Registration Department before relying on it. The Legal check feature in this app covers these points for plots.',
    verified: false,
  },
  {
    id: 'benami',
    source: 'Benami Transactions (Prohibition) Act 1988, amended 2016',
    keywords: ['benami', 'in someone else\'s name', 'in another person\'s name', 'in my wife', 'in my husband', 'in my son', 'in my daughter', 'family name'],
    text: 'The Benami Transactions (Prohibition) Act, 1988, as amended in 2016, prohibits holding property in another person\'s name to hide who actually paid for it. Property bought in a family member\'s name should be documented correctly. For gifts, family transfers and loans used to buy property, consult a lawyer.',
    verified: false,
  },
  {
    id: 'tax',
    source: 'Income Tax Act (property provisions)',
    url: 'https://incometaxindia.gov.in/w/tds-purchase-of-immovable-property',
    keywords: ['tax', 'capital gain', 'income tax', 'tds', '194ia', '194-ia', '26qb', 'section 54', 'sec 54', 'profit on sale', 'home loan interest', '80c'],
    text: 'The Income Tax Act sets the tax on property. Selling a property can create capital gains tax. The rate and whether indexation applies depend on how long the property was held and when it was bought. Section 54 may exempt gains that are reinvested in a residential house, subject to conditions. Buyers of property worth Rs 50 lakh or more must deduct 1% TDS on the higher of the sale price or stamp duty value (Section 194-IA) and file it through Form 26QB. The buyer, not the seller, deducts the tax. Home loan interest and principal have separate deduction limits. Tax rules change often, so check the current year\'s rules on the Income Tax Department website or with a tax professional.',
    verified: false,
  },
  {
    id: 'tenancy',
    source: 'Model Tenancy Act 2019 and state rent laws',
    keywords: ['rent', 'tenant', 'landlord', 'rental agreement', 'eviction', 'security deposit', 'deposit', 'model tenancy'],
    text: 'The Model Tenancy Act, 2019 is a model law for states to adopt or adapt, and rules differ by state. It covers written rental agreements, limits on deposits and rent, and the process for landlords and tenants. Check your state\'s tenancy law for the details that apply to you.',
    verified: false,
  },
  {
    id: 'disputes',
    source: 'Consumer Protection Act 2019 and RERA complaint routes',
    keywords: ['complaint', 'consumer', 'fraud', 'cheat', 'cheated', 'dispute', 'court', 'grievance', 'legal help', 'police'],
    text: 'Property disputes can go to the state RERA authority (for registered projects), to a consumer commission under the Consumer Protection Act, 2019, or to a civil court. For fraud, the police may also be involved. Keep all receipts, agreements and written messages. A lawyer can advise on the right forum and the deadlines.',
    verified: false,
  },
  {
    id: 'buying-checks',
    source: 'Pre-purchase checks (common practice)',
    keywords: ['checklist', 'documents', 'documnets', 'documets', 'what to check', 'need to verify', 'what to verify', 'due diligence', 'before buying', 'verify', 'safe to buy', 'buying process', 'approved layout', 'building plan'],
    text: 'Common checks before buying: the seller\'s title chain (sale deeds going back about 30 years is common practice), the Encumbrance Certificate, land records and mutation, the approved layout or building plan, RERA registration for new projects, and any court cases or acquisition notices. Verify these on the official portals and with a lawyer. Do not pay the full amount before the sale deed is registered.',
    verified: false,
  },
];

export type BotKnowledgeMatch = { source: string; url?: string; text: string; verified: boolean };

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const phraseIn = (text: string, phrase: string) => new RegExp(`[^a-z0-9]${escapeRegExp(phrase)}[^a-z0-9]`).test(text);
const stopWords = new Set(['the', 'and', 'for', 'with', 'what', 'can', 'how', 'does', 'this', 'that', 'from', 'my', 'are', 'there', 'you', 'your', 'about', 'need', 'want', 'when', 'which', 'will', 'have', 'been', 'into', 'any', 'not']);

// The notes and sections that best match the message, best first. Official sections are listed with their section number.
export function botKnowledgeFor(message: string, limit = 6): BotKnowledgeMatch[] {
  const text = ` ${message.toLowerCase().replace(/\s+/g, ' ')} `;
  const words = new Set(text.match(/[a-z]{4,}/g)?.filter(word => !stopWords.has(word)) ?? []);
  const scoredNotes = botKnowledge.map(entry => ({
    score: entry.keywords.filter(keyword => phraseIn(text, keyword)).length * 2,
    match: { source: entry.source, url: entry.url, text: entry.text, verified: entry.verified },
  }));
  const scoredSections = botKnowledgeChunks.map(chunk => {
    const keywordHits = chunk.keywords.filter(keyword => phraseIn(text, keyword)).length * 2;
    const headingHits = chunk.heading.toLowerCase().match(/[a-z]{4,}/g)?.filter(word => words.has(word)).length ?? 0;
    return {
      score: keywordHits + headingHits,
      match: { source: `${chunk.source}, section ${chunk.section} (${chunk.heading})`, url: chunk.url, text: chunk.text, verified: true },
    };
  });
  return [...scoredSections, ...scoredNotes]
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(item => item.match);
}
