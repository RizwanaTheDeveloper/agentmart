// Builds src/lib/chatbot-knowledge-data.ts from the official India property law texts in knowledge-sources/india/.
// Run after changing a text or the section list below: node scripts/build-knowledge.mjs
// The output is committed, so the server does not read files at runtime.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'knowledge-sources', 'india');
const sources = JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8'));
const maxChars = 1800;
// Some compiled texts contain other Acts' sections with the same numbers. A section is taken only if its heading contains this title.
const requiredTitles = {
  'telangana-rules-2017': { 3: 'Information and documents', 4: 'Additional disclosure', 5: 'Grant or rejection', 7: 'Revocation of registration', 8: 'Application for registration by the real estate agent', 12: 'Books of accounts', 14: 'Details to be published', 15: 'Interest payable', 16: 'Timelines for refund', 23: 'Recovery of interest', 25: 'Appeal and the fees', 34: 'Filing of complaint' },
  'consumer-protection-act-2019': { 34: 'Subject to the other provisions', 35: 'A complaint', 39: 'Where the District Commission is satisfied' },
  'income-tax-act-1961': { 45: 'Capital gains', 48: 'Mode of computation', '50C': 'Special provision for full value', 54: 'Profit on sale of property', '194-IA': 'Payment on transfer of certain immovable property' },
};

// Sections to include, with the words that should bring them up in a search.
const wanted = {
  'rera-act-2016': {
    3: ['registration', 'register', 'registered', 'advertise', 'market', 'exempt', 'exemption', 'project', 'rera'],
    4: ['application', 'registration', 'documents', 'sanctioned plan', 'layout', 'escrow', 'seventy', '70', 'account'],
    8: ['lapse', 'revocation', 'revoked', 'registration cancelled', 'authority'],
    9: ['agent', 'agents', 'broker', 'brokers', 'real estate agent'],
    11: ['promoter', 'duties', 'agreement for sale', 'sale', 'allotment', 'builder', 'developer'],
    12: ['advertisement', 'advertise', 'false', 'misrepresentation', 'misleading', 'veracity'],
    13: ['advance', 'deposit', 'booking', 'booking amount', 'ten per cent', 'before agreement'],
    18: ['refund', 'refunds', 'return', 'compensation', 'delay', 'delayed', 'possession', 'interest', 'withdraw', 'builder', 'late'],
    19: ['allottee', 'buyer', 'rights', 'duties', 'information', 'interest', 'possession'],
    31: ['complaint', 'authority', 'grievance', 'dispute', 'file a complaint'],
    40: ['recovery', 'penalty', 'interest', 'arrears'],
    43: ['appellate tribunal', 'appeal', 'appeals', 'tribunal'],
  },
  'registration-act-1908': {
    17: ['registration', 'compulsory', 'register', 'gift', 'lease', 'one year', 'deed', 'instrument'],
    18: ['optional', 'registration', 'lease', 'not exceeding one year'],
    23: ['time', 'presenting', 'present', 'four months', 'registration'],
    34: ['appearance', 'execution', 'admit', 'registering officer', 'registration'],
    35: ['procedure', 'registration', 'fees', 'registering officer', 'refuse'],
    49: ['unregistered', 'evidence', 'effect', 'admitted in evidence', 'not registered'],
    50: ['effect', 'registered', 'priority', 'documents', 'not registered'],
  },
  'tpa-1882': {
    54: ['sale', 'defined', 'price', 'registered instrument', 'registered deed', 'sale of land', 'sale of property', 'hundred rupees', 'rs 100', 'tangible', 'immovable', 'delivery'],
    55: ['rights', 'liabilities', 'buyer', 'seller', 'disclose', 'title', 'documents'],
    58: ['mortgage', 'definition'],
    59: ['mortgage', 'registered', 'instrument'],
    107: ['lease', 'definition', 'registered instrument', 'one year'],
    108: ['lessor', 'lessee', 'rights', 'obligations', 'tenant', 'landlord', 'rent'],
    109: ['lessor', 'lessee', 'transfer', 'rights', 'landlord'],
    122: ['gift', 'definition', 'accepted', 'registered'],
    123: ['gift', 'registered', 'instrument', 'attested', 'two witnesses'],
  },
  'consumer-protection-act-2019': {
    34: ['district commission', 'jurisdiction', 'consumer complaint', 'where to complain', 'pecuniary'],
    35: ['complaint', 'file a complaint', 'how to complain', 'consumer', 'filing', 'fraud', 'unfair trade practice', 'deficiency'],
    39: ['order', 'relief', 'refund', 'compensation', 'punitive', 'directions', 'remedy'],
  },
  'telangana-rules-2017': {
    3: ['registration', 'documents', 'carpet area', 'sanctioned plan', 'information', 'promoter'],
    4: ['disclosure', 'ongoing project', 'ongoing projects', 'website', 'details'],
    5: ['registration', 'grant', 'reject', 'rejection', 'project'],
    7: ['revocation', 'revoked', 'cancel', 'registration cancelled'],
    8: ['agent', 'broker', 'application', 'real estate agent'],
    12: ['accounts', 'records', 'documents', 'books'],
    14: ['website', 'publish', 'details'],
    15: ['interest', 'interest payable', 'delay', 'allottee', 'promoter'],
    16: ['refund', 'refunds', 'timeline', 'timelines', 'return', 'money back'],
    23: ['recovery', 'penalty', 'compensation', 'interest', 'arrears'],
    25: ['appeal', 'appellate', 'fees', 'tribunal'],
    34: ['complaint', 'file a complaint', 'inquiry', 'authority', 'grievance'],
  },
  'income-tax-act-1961': {
    45: ['capital gains', 'capital gain', 'profit on sale', 'sale', 'transfer', 'gain', 'tax on sale'],
    48: ['capital gains', 'cost of acquisition', 'indexation', 'computation', 'indexed cost'],
    '50C': ['capital gains', 'stamp duty value', 'guideline value', 'circle rate', 'sale price lower'],
    54: ['residential house', 'reinvest', 'reinvestment', 'exemption', 'capital gains', 'profit on sale', 'house property', 'section 54'],
    '194-IA': ['tds', 'tax deducted', '194ia', '194-ia', 'buyer', 'purchase', 'immovable property', '1%', 'one per cent', '50 lakh', 'stamp duty value'],
  },
};

// The PDF text sometimes has a stray letter before a section number, such as "e 54. ..."; the letter is ignored.
const headingPattern = /^\s{0,40}(?:[a-zA-Z]\s|\d+\[)?(\d+(?:-[A-Z]{1,2}|[A-Z]{0,2}))\.\s+(.+)$/;

function normalize(text) {
  return text.replace(/\f/g, '\n').split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(line => line && !/^\d+$/.test(line)).join(' ');
}

// A section can appear several times: in the table of contents (where the next line is another heading, so it is short)
// and in the body. For each wanted number, keep the occurrence whose text runs longest up to the next heading.
function sectionsOf(text, numbers, titles = {}) {
  const lines = text.split(/\r?\n/);
  const headings = lines.map((line, index) => ({ index, match: line.match(headingPattern) })).filter(h => h.match);
  const best = new Map();
  headings.forEach((h, k) => {
    if (!numbers.includes(h.match[1])) return;
    if (titles[h.match[1]] && !h.match[2].includes(titles[h.match[1]])) return;
    const end = headings[k + 1] ? headings[k + 1].index : Math.min(lines.length, h.index + 200);
    const block = normalize(lines.slice(h.index, end).join('\n'));
    // A body has "(1)" or "--" near its heading; a table-of-contents entry does not, so body occurrences win.
    const bodyLike = /\(1\)|--/.test(block.slice(0, 300));
    const score = (bodyLike ? 1e6 : 0) + block.length;
    if (!best.has(h.match[1]) || best.get(h.match[1]).score < score) best.set(h.match[1], { block, title: h.match[2], index: h.index, score });
  });
  return [...best.entries()].map(([number, { block, title, index }]) => ({
    number,
    heading: title.replace(/\.?--.*$/, '').replace(/\.$/, ''),
    // Some sections are followed directly by a numbered line (for example a sub-heading), which cuts them short.
    // In that case take the text that follows as a fixed window.
    text: (block.length < 300 ? normalize(lines.slice(index, index + 60).join('\n')) : block).slice(0, maxChars),
  }));
}

const chunks = [];
for (const source of sources) {
  const text = readFileSync(join(dir, source.file), 'utf8');
  if (source.mode === 'document' && source.split === 'headings') {
    // A document with headings written as "Heading:- text": each heading starts its own section.
    const body = normalize(text);
    // Headings are "Heading:- text" by default; a source can give its own splitPattern (the first group is the heading).
    const pattern = source.splitPattern ? new RegExp(source.splitPattern, 'g') : /(?:^|\s)([A-Z][A-Za-z ,'\/()&-]{3,90}):-\s/g;
    const starts = [...body.matchAll(pattern)].filter(match => match[1].trim().includes(' '));
    starts.forEach((match, k) => {
      const from = match.index + match[0].indexOf(match[1]);
      const to = k + 1 < starts.length ? starts[k + 1].index : body.length;
      const heading = match[1].trim();
      const piece = body.slice(from, to).trim();
      // A question with no answer text (a split artifact) is not useful to search.
      if (piece.length < 40) return;
      for (let offset = 0, part = 1; offset < piece.length; offset += maxChars, part++) {
        if (piece.length - offset < 40) break; // a tiny tail is not worth a section
        chunks.push({
          id: `${source.id}-${heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}${part > 1 ? `-${part}` : ''}`,
          source: source.title,
          url: source.url,
          section: heading,
          heading,
          keywords: [heading.toLowerCase(), ...source.keywords],
          text: piece.slice(offset, offset + maxChars),
        });
      }
    });
    continue;
  }
  if (source.mode === 'document') {
    // A document without numbered sections: split it into parts of about 1,500 characters, at sentence ends where possible.
    const body = normalize(text);
    let start = 0;
    let part = 1;
    while (start < body.length) {
      let end = Math.min(body.length, start + 1500);
      if (end < body.length) {
        const stop = body.lastIndexOf('. ', end);
        if (stop > start + 800) end = stop + 1;
      }
      chunks.push({ id: `${source.id}-part${part}`, source: source.title, url: source.url, section: `part ${part}`, heading: source.title, keywords: source.keywords, text: body.slice(start, end).trim() });
      start = end;
      part++;
    }
    continue;
  }
  for (const section of sectionsOf(text, Object.keys(wanted[source.id]), requiredTitles[source.id])) {
    chunks.push({
      id: `${source.id}-s${section.number}`,
      source: source.title,
      url: source.url,
      section: section.number,
      heading: section.heading.replace(/\.?--.*$/, '').replace(/\.$/, ''),
      keywords: wanted[source.id][section.number],
      text: section.text,
    });
  }
}

const out = `// GENERATED by scripts/build-knowledge.mjs from knowledge-sources/india/. Do not edit by hand.
// Official texts: ${sources.map(s => s.title).join('; ')}.

export type BotKnowledgeChunk = { id: string; source: string; url: string; section: string; heading: string; keywords: string[]; text: string };

export const botKnowledgeChunks: BotKnowledgeChunk[] = ${JSON.stringify(chunks, null, 2)};
`;
writeFileSync(join(root, 'src', 'lib', 'chatbot-knowledge-data.ts'), out);
console.log(`Wrote ${chunks.length} sections:`);
for (const c of chunks) console.log(`  ${c.source.split(',')[0]} s.${c.section} ${c.heading.slice(0, 70)} (${c.text.length} chars)`);
