// Live check of Airaa: Gemini writes every reply, with the app's FAQ and knowledge excerpts as its reference.
// Usage: node scripts/eval-airaa-live.mjs
// The Gemini key is read from frontend/seller/.env.local (GEMINI_API_KEY) and is never printed.
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const root = new URL('../', import.meta.url);
const envFile = new URL('../../frontend/seller/.env.local', import.meta.url);
const keyLine = readFileSync(envFile, 'utf8').split(/\r?\n/).find(line => line.startsWith('GEMINI_API_KEY='));
if (!keyLine?.slice('GEMINI_API_KEY='.length).trim()) throw new Error('GEMINI_API_KEY is missing from frontend/seller/.env.local');
process.env.GEMINI_API_KEY = keyLine.slice('GEMINI_API_KEY='.length).trim();

// The files are joined into one module with their imports removed.
const files = ['chatbot-search.ts', 'chatbot-ai.ts'];
const sources = [
  ...files.map(file => readFileSync(new URL(`src/lib/${file}`, root), 'utf8')),
  readFileSync(new URL('src/config/external-services.ts', root), 'utf8'),
];
const source = sources.map(text => text.replace(/^import [^;]*;.*\r?\n/gm, '')).join('\n');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const bot = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

// Sample listings (the same shape the API tests use).
const listings = [
  { id: 'a', title: 'Flat A', type: 'Apartment', purpose: 'Sale', price: 4500000, area: 1200, unit: 'sq ft', city: 'Vijayawada', locality: 'Benz Circle', facing: 'East', bedrooms: 2 },
  { id: 'b', title: 'Flat B', type: 'Apartment', purpose: 'Sale', price: 7500000, area: 1600, unit: 'sq ft', city: 'Vijayawada', locality: 'Benz Circle', facing: 'North-East', bedrooms: 3 },
  { id: 'c', title: 'Plot C', type: 'Plot', purpose: 'Sale', price: 2000000, area: 200, unit: 'sq yd', city: 'Guntur', locality: 'Brodipet', facing: 'West' },
  { id: 'd', title: 'Plot D', type: 'Plot', purpose: 'Sale', price: 3000000, area: 300, unit: 'sq yd', city: 'Guntur', locality: 'Brodipet', facing: 'East' },
  { id: 'e', title: 'House E', type: 'House', purpose: 'Rent', price: 15000, area: 1000, unit: 'sq ft', city: 'Guntur', locality: 'Brodipet', bedrooms: 2 },
];
const cities = ['Guntur', 'Vijayawada', 'Amaravati'];

// [question, word the answer should contain (case-insensitive), role]
const cases = [
  ['How much is the EMI on 50 lakh for 20 years at 8.5%?', 'emi', 'buyer'],
  ['2 BHK flats in Vijayawada under 50 lakhs', 'flat', 'buyer'],
  ['east facing plot in brodipet', 'plot', 'buyer'],
  ['house for rent below 20k', 'house', 'buyer'],
  ['what documents do I need to buy a flat?', 'document', 'buyer'],
  ['list of documents for a plot purchase', 'document', 'buyer'],
  ['How do I contact a seller?', 'seller', 'buyer'],
  ['my father is worried about buying a plot', 'plot', 'buyer'],
  ['how many sq yards is 200 sq ft', 'sq', 'buyer'],
  ['I want to talk to a person', 'support', 'buyer'],
  ['what is the capital of France?', 'airaa', 'buyer'],
  ['hello', 'airaa', 'buyer'],
  ['how do I list my property for sale?', 'list', 'seller'],
  ['what is RERA?', 'rera', 'buyer'],
  ['is stamp duty payable on a plot in Andhra Pradesh?', 'stamp', 'buyer'],
];

const keys = { gemini: process.env.GEMINI_API_KEY };
const history = [];
let passed = 0;
let aiErrors = 0;
for (const [message, expected, role] of cases) {
  const ai = await bot.botAiAnswer({ message, role, cities, history: [] }, { keys });
  const reply = ai?.reply ?? '';
  await new Promise(done => setTimeout(done, 2000)); // stay inside the free tier's per-minute limit
  const ok = reply.toLowerCase().includes(expected.toLowerCase());
  if (!ai?.reply) aiErrors++;
  if (ok) passed++;
  console.log(`\n${ok ? 'PASS' : 'CHECK'}  ${message}`);
  console.log(`  Gemini:      ${(reply || '(no reply)').replace(/\s+/g, ' ').slice(0, 300)}`);
  if (ai?.search) console.log(`  search:      ${JSON.stringify(ai.search)}`);
}
console.log(`\n${passed} of ${cases.length} replies contain the expected word; ${aiErrors} got no Gemini reply.`);
