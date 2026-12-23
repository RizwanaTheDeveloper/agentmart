import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Both files are joined with their imports removed, as the other chatbot tests do.
const source = ['chatbot-knowledge-data.ts', 'chatbot-knowledge.ts'].map(file => readFileSync(new URL(`../src/lib/${file}`, import.meta.url), 'utf8').replace(/^import .*\r?\n/gm, '')).join('\n');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { botKnowledgeFor, botKnowledgeChunks } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const top = message => botKnowledgeFor(message);

test('the official RERA text is searched for a refund question', () => {
  const [first] = top('my builder delayed possession, can I get a refund?');
  assert.match(first.source, /Real Estate \(Regulation and Development\) Act, 2016, section 18/);
  assert.equal(first.verified, true);
  assert.match(first.text, /return the amount received|with interest/);
});

test('a registration question gets the Registration Act or the registration FAQ', () => {
  const sources = top('is it compulsory to register a sale deed?').map(m => m.source).join(' | ');
  assert.match(sources, /Registration Act/);
});

test('the Rs 100 sale rule comes from the Transfer of Property Act, section 54', () => {
  const sale = top('does a sale of land need a registered deed?').find(m => /Transfer of Property Act, 1882, section 54/.test(m.source));
  assert.ok(sale, 'section 54 should be returned');
  assert.match(sale.text, /hundred rupees and up/);
});

test('keywords match whole words only, so "rent" does not match "parent" or "current"', () => {
  assert.deepEqual(top('my parent is checking the current status'), []);
});

test('an unrelated message gets no excerpts', () => {
  assert.deepEqual(top('hello, how are you today?'), []);
});

test('the number of excerpts is limited', () => {
  assert.ok(botKnowledgeFor('rera registration stamp duty mutation tax tenant complaint checklist benami 22a lease sale gift', 4).length <= 4);
});

test('every generated official section has a source, URL and text', () => {
  assert.ok(botKnowledgeChunks.length >= 25);
  for (const chunk of botKnowledgeChunks) {
    assert.ok(chunk.source && chunk.url && chunk.text.length > 50, chunk.id);
  }
});

test('TDS on buying property comes from the Income-tax Act, section 194-IA', () => {
  const first = top('do I have to deduct TDS when I buy a flat worth 60 lakh?').find(m => /section 194-IA/.test(m.source));
  assert.ok(first, 'section 194-IA should be returned');
  assert.match(first.text, /1 ?%|one per cent/);
});

test('a consumer complaint question gets the Consumer Protection Act, section 35', () => {
  const sources = top('how do I file a consumer complaint against a builder for fraud?').map(m => m.source);
  assert.ok(sources.some(source => /Consumer Protection Act, 2019, section 35/.test(source)), sources.join(' | '));
});

test('the Telangana rules are searched for refund timelines', () => {
  const sources = top('what is the timeline for refund if the project is delayed in Telangana?').map(m => m.source);
  assert.ok(sources.some(source => /Telangana State Real Estate.*section 16/.test(source)), sources.join(' | '));
});

test('the Model Tenancy background note is searched for tenant and landlord questions', () => {
  const sources = top('what does the model tenancy law say about security deposit for tenants?').map(m => m.source);
  assert.ok(sources.some(source => /Model Tenancy Act.*part/.test(source)), sources.join(' | '));
});

test('a buyer question about legal documents gets the Telangana purchase precautions', () => {
  const sources = top('what legal documents do I need to verify to buy a property?').map(m => m.source);
  assert.ok(sources.some(source => /Property Purchase - Precautions/.test(source)), sources.join(' | '));
});

test('an encumbrance certificate question gets the EC section of the precautions', () => {
  const match = top('how do I check the encumbrance certificate before buying land?').find(m => /Encumbrance Certificate/.test(m.source));
  assert.ok(match, 'EC section should be returned');
  assert.match(match.text, /legal dues/);
});

test('an Andhra Pradesh encumbrance question gets the AP IGRS precautions, not only the Telangana page', () => {
  const sources = top('how do I check the encumbrance certificate for a property in Andhra Pradesh before buying?').map(m => m.source);
  assert.ok(sources.some(source => /Andhra Pradesh Registration Department.*Encumbrance Certificate|Property Purchase - Precautions \(FAQ\) s\./.test(source) || /\(FAQ\), section Encumbrance Certificate/.test(source)), sources.join(' | '));
});

test('the AP title check explains that a seller can pass only the title he holds', () => {
  const match = top('how do I verify the title of the seller before buying a plot in Andhra Pradesh?').find(m => /Check the title of the property/.test(m.source));
  assert.ok(match, 'AP title section should be returned');
  assert.match(match.text, /better title than/);
});

test('a seller asking how to register a sale gets the registration procedure', () => {
  const sources = top('how do I register the sale of my house, what steps are needed?').map(m => m.source);
  assert.ok(sources.some(source => /Procedure for Document Registration|Procedure, Checklist|Registration FAQ|Sale Deed Preparation/.test(source)), sources.join(' | '));
});

test('a seller asking about the four-month deadline gets an answer that mentions four months', () => {
  const texts = top('within how many months must a sale deed be registered after signing?').map(m => m.text).join(' ');
  assert.match(texts, /four months/);
});

test('a seller asking what to prepare for a sale deed gets the sale deed requirements', () => {
  const match = top('what should a sale deed include when I sell my flat?').find(m => /Sale Deed Preparation/.test(m.source));
  assert.ok(match, 'sale deed requirements should be returned');
});

test('a first-time buyer asking what stamp duty is gets the stamp duty FAQ', () => {
  const sources = top('what is stamp duty on a property, is it a tax?').map(m => m.source);
  assert.ok(sources.some(source => /FAQs on Stamp Duty|FAQs on Stamp Duty/.test(source)), sources.join(' | '));
});

test('an NRI asking whether they can buy property gets the NRI FAQ', () => {
  const sources = top('can an NRI buy property in Andhra Pradesh and register it?').map(m => m.source);
  assert.ok(sources.some(source => /NRI Registration FAQ/.test(source)), sources.join(' | '));
});

