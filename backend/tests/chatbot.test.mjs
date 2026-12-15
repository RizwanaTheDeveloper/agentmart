import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// The two files are joined with their imports removed, as the API tests do.
const source = ['chatbot-lang.ts', 'chatbot.ts'].map(file => readFileSync(new URL(`../src/lib/${file}`, import.meta.url), 'utf8').replace(/^import .*\r?\n/gm, '')).join('\n');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const bot = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const places = { cities: ['Guntur', 'Vijayawada', 'Amaravati'], localities: ['Benz Circle', 'Brodipet'] };
const listings = [
  { id: 'a', title: 'Flat A', type: 'Apartment', purpose: 'Sale', price: 4500000, area: 1200, unit: 'sq ft', city: 'Vijayawada', locality: 'Benz Circle', facing: 'East', bedrooms: 2 },
  { id: 'b', title: 'Flat B', type: 'Apartment', purpose: 'Sale', price: 7500000, area: 1600, unit: 'sq ft', city: 'Vijayawada', locality: 'Benz Circle', facing: 'North-East', bedrooms: 3 },
  { id: 'c', title: 'Plot C', type: 'Plot', purpose: 'Sale', price: 2000000, area: 200, unit: 'sq yd', city: 'Guntur', locality: 'Brodipet', facing: 'West' },
  { id: 'd', title: 'Plot D', type: 'Plot', purpose: 'Sale', price: 3000000, area: 300, unit: 'sq yd', city: 'Guntur', locality: 'Brodipet', facing: 'East' },
  { id: 'e', title: 'House E', type: 'House', purpose: 'Rent', price: 15000, area: 1000, unit: 'sq ft', city: 'Guntur', locality: 'Brodipet', bedrooms: 2 },
];

test('reads BHK, type, place, purpose, facing and Indian price words', () => {
  assert.deepEqual(bot.botParse('2 BHK flats in Vijayawada under 50 lakhs', places), { bedrooms: 2, type: 'Apartment', city: 'Vijayawada', maxPrice: 5000000 });
  assert.deepEqual(bot.botParse('east facing plot in brodipet between 20 and 35 lakhs', places), { type: 'Plot', facing: 'east', minPrice: 2000000, maxPrice: 3500000, locality: 'Brodipet' });
  assert.deepEqual(bot.botParse('house for rent below 20k', places), { type: 'House', purpose: 'Rent', maxPrice: 20000 });
  assert.equal(bot.botParse('villa above 1.5 cr', places).minPrice, 15000000);
  assert.equal(bot.botParse('three bedroom house', places).bedrooms, 3);
  assert.equal(bot.botParse('plots in Tenali', places).unknownPlace, 'tenali');
  assert.equal(bot.botParse('2 bhk built in 2024', places).maxPrice, undefined, 'a year is not a price');
});

test('searches the given listings and loosens filters when nothing matches exactly', () => {
  const r = bot.botReply({ message: '2 bhk apartment in Vijayawada under 50L', listings });
  assert.deepEqual(r.listings.map(l => l.id), ['a']); assert.equal(r.total, 1);
  assert.match(r.reply, /^I found 1 match for 2 BHK apartments/);
  assert.match(bot.botReply({ message: 'average price of 3 bhk flats', listings }).reply, /^Only 1 published listing matches .* Its asking price is ₹75 L/);
  const loose = bot.botReply({ message: 'south facing plots in Guntur', listings });
  assert.match(loose.reply, /Without the facing filter/); assert.deepEqual(loose.listings.map(l => l.id), ['c', 'd']);
  const none = bot.botReply({ message: 'plots in Tenali', listings });
  assert.match(none.reply, /no published properties in "tenali"/i); assert.equal(none.listings.length, 0);
});

test('follow-ups refine the previous search; "new search" starts over', () => {
  const first = bot.botReply({ message: 'plots in Guntur', listings });
  assert.equal(first.total, 2);
  const next = bot.botReply({ message: 'under 25 lakhs', listings, context: first.query });
  assert.deepEqual(next.listings.map(l => l.id), ['c']);
  const reset = bot.botReply({ message: 'new search: flats', listings, context: first.query });
  assert.equal(reset.query.city, undefined); assert.equal(reset.total, 2);
});

test('answers averages, FAQs for each role, greetings and unknown messages', () => {
  const avg = bot.botReply({ message: 'average price of plots in Guntur', role: 'seller', listings });
  assert.match(avg.reply, /average price is ₹25 L/); assert.match(avg.reply, /per sq yd/);
  assert.equal(bot.botReply({ message: 'How do I compare properties?', listings }).faq, 'compare');
  assert.equal(bot.botReply({ message: 'how can I check EC for a plot', listings }).faq, 'ec');
  assert.equal(bot.botReply({ message: 'how do I upload photos', role: 'seller', listings }).faq, 'photos');
  assert.equal(bot.botReply({ message: 'forgot password', role: 'seller', listings }).faq, 'password');
  assert.equal(bot.botReply({ message: 'How do I add photos?', role: 'seller', listings }).faq, 'photos');
  assert.equal(bot.botReply({ message: 'How do I add a property?', role: 'seller', listings }).faq, 'add');
  assert.match(bot.botReply({ message: 'hello', listings }).reply, /iSmart Realty Assistant/);
  assert.match(bot.botReply({ message: 'purple elephants', listings }).reply, /didn't get that/);
});

test('cleans a context sent back by the app', () => {
  assert.deepEqual(bot.botCleanQuery({ city: 'Guntur', bedrooms: 2.5, maxPrice: -1, purpose: 'Lease', evil: 'x' }), { city: 'Guntur' });
  assert.equal(bot.botCleanQuery('nope'), undefined);
  assert.equal(bot.botMoney(12500000), '₹1.25 Cr'); assert.equal(bot.botMoney(4500000), '₹45 L'); assert.equal(bot.botMoney(4500000, 'hi'), '₹45 लाख');
});

test('understands Telugu, in Telugu script and in English letters', () => {
  const r = bot.botReply({ message: 'విజయవాడలో 50 లక్షల లోపు 2 బీహెచ్‌కే ఫ్లాట్లు', listings });
  assert.equal(r.query.city, 'Vijayawada'); assert.equal(r.query.maxPrice, 5000000); assert.equal(r.query.bedrooms, 2); assert.equal(r.query.type, 'Apartment');
  assert.deepEqual(r.listings.map(l => l.id), ['a']);
  assert.match(r.reply, /దొరికాయి/); assert.match(r.reply, /విజయవాడలో/); assert.match(r.reply, /50 లక్షలు లోపు/);
  assert.deepEqual(bot.botReply({ message: 'గుంటూరులో తూర్పు ముఖం ప్లాట్లు', listings }).listings.map(l => l.id), ['d']);
  assert.equal(bot.botReply({ message: 'guntur lo adde illu', listings }).listings[0].id, 'e');
  assert.equal(bot.botReply({ message: 'ఈసీ ఎలా చూడాలి?', listings }).faq, 'ec');
  assert.match(bot.botReply({ message: 'అమ్మకందారును ఎలా సంప్రదించాలి?', listings }).reply, /చాట్ ప్రారంభించండి/);
  assert.match(bot.botReply({ message: 'నమస్కారం', listings }).reply, /iSmart Realty అసిస్టెంట్/);
  assert.match(bot.botReply({ message: 'తెనాలిలో ప్లాట్లు', listings }).reply, /"తెనాలి"లో ప్రస్తుతం/);
  assert.match(bot.botReply({ message: 'గుంటూరులో ప్లాట్ల సగటు ధర', role: 'seller', listings }).reply, /సగటు ధర ₹25 లక్షలు/);
});

test('understands Hindi, in Devanagari and in English letters', () => {
  const r = bot.botReply({ message: 'विजयवाड़ा में 50 लाख तक 2 बीएचके फ्लैट दिखाओ', listings });
  assert.deepEqual(r.listings.map(l => l.id), ['a']); assert.match(r.reply, /मिलीं/); assert.match(r.reply, /विजयवाड़ा में/);
  assert.deepEqual(bot.botParse(bot.botNormalize('20 से 35 लाख के बीच प्लॉट').text), { type: 'Plot', minPrice: 2000000, maxPrice: 3500000 });
  assert.equal(bot.botReply({ message: 'guntur mein 20 hazar se kam kiraye ka ghar', listings }).listings[0].id, 'e');
  assert.equal(bot.botReply({ message: 'तुलना कैसे करें?', listings }).faq, 'compare');
  assert.equal(bot.botReply({ message: 'प्रॉपर्टी कैसे जोड़ें?', role: 'seller', listings }).faq, 'add');
  assert.equal(bot.botReply({ message: 'फोटो कैसे जोड़ें?', role: 'seller', listings }).faq, 'photos');
  assert.match(bot.botReply({ message: 'पासवर्ड भूल गया', role: 'seller', listings }).reply, /SMS कोड/);
});

test('answers in the app language for English text, and every starter and chip is understood', () => {
  assert.match(bot.botReply({ message: 'plots in Guntur', lang: 'hi', listings }).reply, /गुंटूर में प्लॉट/);
  for (const lang of ['en', 'te', 'hi']) {
    const copy = bot.botCopy[lang];
    for (const role of ['buyer', 'seller']) for (const starter of copy.starters[role]) assert.doesNotMatch(bot.botReply({ message: starter, role, lang, listings }).reply, /didn't get|అర్థం కాలేదు|समझ नहीं/, `${lang} ${role}: ${starter}`);
    const first = bot.botReply({ message: copy.starters.buyer[1], lang, listings });
    assert.equal(bot.botReply({ message: copy.chips.under50, lang, listings, context: first.query }).query.maxPrice, 5000000, lang);
    assert.equal(bot.botReply({ message: copy.chips.rent, lang, listings, context: first.query }).query.purpose, 'Rent', lang);
    assert.match(bot.botReply({ message: copy.chips.average, lang, listings, context: first.query }).reply, /₹/, lang);
    assert.equal(bot.botReply({ message: copy.chips.fresh, lang, listings, context: first.query }).query.type, undefined, lang);
  }
  // The buyer app's existing translations of its help question reach the same answer.
  for (const m of ['అమ్మకందారుని ఎలా సంప్రదించాలి?', 'मैं विक्रेता से संपर्क कैसे करूँ?']) assert.equal(bot.botReply({ message: m, listings }).faq, 'contact', m);
  for (const id of Object.keys(bot.botFaqAnswers.te)) assert.ok(bot.botFaqAnswers.hi[id], `Hindi answer for ${id}`);
});
