import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// The two files are joined with their imports removed, as the API tests do.
const source = ['chatbot-lang.ts', 'chatbot-general.ts', 'chatbot.ts'].map(file => readFileSync(new URL(`../src/lib/${file}`, import.meta.url), 'utf8').replace(/^import .*\r?\n/gm, '')).join('\n');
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

test('search answers carry a price summary of every match, and "rate in" asks for prices', () => {
  const r = bot.botReply({ message: 'plots in Guntur', listings });
  assert.deepEqual(r.stats, { count: 2, avg: 2500000, min: 2000000, max: 3000000, rate: 10000, unit: 'sq yd' });
  assert.equal(bot.botReply({ message: 'flats in Vijayawada', listings }).stats.rate, Math.round((4500000 / 1200 + 7500000 / 1600) / 2));
  const rate = bot.botReply({ message: 'rate in Guntur for plots', listings });
  assert.match(rate.reply, /average price is ₹25 L/); assert.equal(rate.stats.count, 2);
  assert.equal(bot.botReply({ message: 'How do I compare properties?', listings }).stats, undefined);
});

test('the documents checklist is step by step and fits the kind of property asked about', () => {
  const all = bot.botReply({ message: 'what are the legal documents that i need to verify before buying a property', listings });
  assert.equal(all.topic, 'checklist'); assert.equal(all.listings.length, 0);
  assert.match(all.reply, /1\. Title deed/); assert.match(all.reply, /Encumbrance Certificate/);
  for (const part of ['For a plot or land', 'For a flat or a new project', 'For an independent house', 'Red flags', 'Check risks']) assert.ok(all.reply.includes(part), part);
  const flat = bot.botReply({ message: 'documents to verify before buying a flat', listings });
  assert.equal(flat.topic, 'checklist'); assert.ok(flat.reply.includes('RERA registration of the project')); assert.ok(!flat.reply.includes('For a plot'));
  const plot = bot.botReply({ message: 'what documents should i check before buying a plot', role: 'seller', listings });
  assert.ok(plot.reply.includes('NALA conversion')); assert.ok(!plot.reply.includes('Check risks'), 'no buyer button hint for sellers');
  assert.match(bot.botReply({ message: 'కొనే ముందు ఏ పత్రాలు చూడాలి', lang: 'te', listings }).reply, /./);
  assert.equal(bot.botReply({ message: 'plots in Guntur', listings }).total, 2, 'a search is still a search');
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
  assert.match(bot.botReply({ message: 'help', listings }).reply, /Airaa, your iSmart Realty assistant/);
  // A greeting gets a short hello, not the welcome the chat already shows.
  for (const m of ['hi', 'HI', 'Hi!', 'hii', 'hello', 'hi there', 'hello bot', 'hey assistant', 'hlo', 'hai', 'yo', 'hi sir', 'namaste']) assert.match(bot.botReply({ message: m, listings }).reply, /^Hello! 👋 How can I help you today\?/, m);
  assert.match(bot.botReply({ message: 'good morning', listings }).reply, /^Good morning! 👋/);
  assert.match(bot.botReply({ message: 'Good evening!', listings, role: 'seller' }).reply, /^Good evening! 👋 How can I help with your listings/);
  assert.match(bot.botReply({ message: 'హాయ్', listings }).reply, /^నమస్కారం! 👋 ఈరోజు/);
  assert.match(bot.botReply({ message: 'नमस्ते', listings }).reply, /^नमस्ते! 👋 आज/);
  assert.match(bot.botReply({ message: 'hi', listings, lang: 'te' }).reply, /^నమస్కారం!/);
  assert.match(bot.botReply({ message: 'hi how are you', listings }).reply, /doing well/);
  assert.equal(bot.botReply({ message: 'hi, 2 bhk flats in Vijayawada', listings }).total, 1);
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
  assert.match(bot.botReply({ message: 'నమస్కారం', listings }).reply, /^నమస్కారం! 👋/);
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

test('understands voice typing: spoken numbers, and English words written in Telugu or Hindi letters', () => {
  const parse = message => bot.botParse(bot.botNormalize(message).text, places);
  assert.deepEqual(parse('గుంటూరులో త్రీ బీహెచ్‌కే హౌస్ కావాలి'), { bedrooms: 3, type: 'House', city: 'Guntur' });
  assert.deepEqual(parse('విజయవాడలో టూ బిహెచ్‌కే ఫ్లాట్ 60 లాక్స్ లోపు'), { bedrooms: 2, type: 'Apartment', maxPrice: 6000000, city: 'Vijayawada' });
  assert.deepEqual(parse('డబుల్ బెడ్‌రూమ్ ఇల్లు రెంట్‌కి కావాలి'), { bedrooms: 2, type: 'House', purpose: 'Rent' });
  assert.deepEqual(parse('గుంటూరులో ఇళ్ళు చూపించండి'), { type: 'House', city: 'Guntur' });
  assert.deepEqual(parse('అండర్ 50 లాక్స్ ప్లాట్స్'), { type: 'Plot', maxPrice: 5000000 });
  assert.equal(parse('యాభై లక్షల లోపు ఇల్లు').maxPrice, 5000000);
  assert.equal(parse('యాభై ఐదు లక్షల లోపు ఇల్లు').maxPrice, 5500000);
  assert.equal(parse('పదిహేను లక్షల లోపు ప్లాట్').maxPrice, 1500000);
  assert.deepEqual(parse('गुंटूर में थ्री बीएचके हाउस दिखाओ'), { bedrooms: 3, type: 'House', city: 'Guntur' });
  assert.deepEqual(parse('टू बीएचके फ्लैट रेंट पर'), { bedrooms: 2, type: 'Apartment', purpose: 'Rent' });
  assert.equal(parse('पचास लाख से कम घर').maxPrice, 5000000);
  assert.equal(parse('डेढ़ करोड़ से कम मकान').maxPrice, 15000000);
  assert.equal(parse('కరెంట్ బిల్లు').purpose, undefined, 'electricity is not rent');
});

test('understands everyday Telugu and Hindi phrases typed in English letters, however they are spelled', () => {
  const ask = message => bot.botReply({ message, listings }).reply;
  const about = ask('who are you'), fine = ask('how are you');
  for (const m of ['evaru nuvvu', 'nuvvu evaru', 'Nuvu yevaru?', 'meeru evaru', 'nee peru enti', 'mee peru emiti', 'nuvvu em chestav', 'tum kaun ho', 'aap kaun hain', 'tumhara naam kya hai', 'aap kya kar sakte ho']) assert.equal(ask(m), about, m);
  for (const m of ['ela unnav', 'ela unnavu', 'meeru ela unnaru', 'bagunnara', 'kaise ho', 'aap kaise hain', 'kya haal hai']) assert.equal(ask(m), fine, m);
  for (const m of ['EC ante enti', 'ec ante emiti', 'ec kya hai', 'ec kya hota hai']) assert.equal(bot.botReply({ message: m, listings }).topic, bot.botReply({ message: 'what is ec', listings }).topic, m);
  assert.deepEqual(bot.botReply({ message: 'guntur lo plots chupandi', listings }).listings.map(l => l.id), ['c', 'd']);
  for (const m of ['evaru', 'Evaru?', 'yevaru', 'evaru andi', 'kaun', 'who', 'peru', 'ఎవరు', 'कौन']) assert.equal(bot.botReply({ message: m, listings, lang: 'en' }).reply, bot.botReply({ message: 'who are you', listings, lang: /[ఎ]/.test(m) ? 'te' : /[क]/.test(m) ? 'hi' : 'en' }).reply, m);
  assert.equal(ask('enti'), ask('help'));
  // English is left alone.
  for (const m of ['who are you', '2 bhk flats in Vijayawada under 50 lakhs', 'how do I save a property?']) assert.equal(bot.botNormalize(m).text, m);
});

test('answers to its name, Airaa', () => {
  const ask = message => bot.botReply({ message, listings });
  for (const m of ['Airaa', 'aira?', 'who is Airaa', 'what is your name', 'aira evaru', 'ఐరా ఎవరు', 'आयरा कौन है']) assert.match(ask(m).reply, /Airaa/, m);
  for (const m of ['hi aira', 'Hello Airaa!', 'good morning aira']) assert.match(ask(m).reply, /^(Hello|Good morning)! /, m);
  assert.match(ask('హాయ్ ఐరా').reply, /^నమస్కారం! /); assert.match(ask('नमस्ते आयरा').reply, /^नमस्ते! /);
  for (const m of ['aira show me plots in Guntur', 'Airaa, plots in Guntur']) assert.deepEqual(ask(m).listings.map(l => l.id), ['c', 'd'], m);
});

test('tells "emi" (what, in Telugu) from a loan EMI', () => {
  const reply = message => bot.botReply({ message, listings });
  for (const m of ['naku illu konalante bhayam ga undi, emi cheyali?', 'Emi cheyali', 'emi cheyyali ippudu', 'nenu emi cheyanu', 'loan raledu, emi cheyali', 'neeku emi kavali', 'emi ledu', 'inka emi undi', 'emi jarigindi', 'idi emi?', 'emi anukuntunnav']) assert.notEqual(reply(m).topic, 'emi', m);
  for (const m of ['naku illu konalante bhayam ga undi, emi cheyali?', 'emi cheyali', 'emi jarigindi', 'idi emi?']) assert.equal(reply(m).unknown, true, m);
  for (const m of ['emi', 'EMI', 'EMI kavali', 'home loan emi entha', 'loan emi kavali', 'emi entha avutundi', '40 lakhs emi entha', 'emi ela calculate cheyali', 'emi calculator', 'nela emi entha kattali', 'EMI ante enti', 'what is emi', 'emi kitna hoga', 'bank emi istundi']) assert.equal(reply(m).topic, 'emi', m);
  assert.match(reply('40 lakhs loan emi 8.5% 20 years').reply, /₹34,713/);
});

test('marks ordinary conversation for the AI backup, even when it mentions a property word', () => {
  const unknown = message => !!bot.botReply({ message, listings }).unknown;
  for (const m of ['I feel nervous about my first home', 'మా నాన్నగారు అపార్ట్‌మెంట్ వద్దంటున్నారు, నేనేం చేయాలి', 'मकान खरीदने से मुझे डर लग रहा है', 'I need some advice from a friend', 'should I buy a house now or wait']) assert.equal(unknown(m), true, m);
  for (const m of ['flats', 'ఇళ్లు', 'मकान', 'independent house please', 'I want a big house with a garden', 'show me all the houses you have', 'ప్లాట్లు చూపించండి', 'my family needs a house in Guntur', 'a nice flat for my parents under 50 lakhs', 'average price of plots these days', 'any good flats for rent right now']) assert.equal(unknown(m), false, m);
  assert.equal(bot.botReply({ message: 'I feel nervous about my first home', listings }).listings.length, 1, 'without the AI the search still answers');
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

test('answers general questions: small talk, real-estate terms, EMI and land areas', () => {
  const ask = (message, extra = {}) => bot.botReply({ message, listings, ...extra });
  assert.match(ask('who are you?').reply, /Airaa, your iSmart Realty assistant/);
  assert.match(ask('are you a human?').reply, /not a person/);
  assert.match(ask('how are you').reply, /doing well/);
  assert.match(ask('tell me a joke').reply, /window pains/);
  assert.match(ask('what time is it').reply, /India time/);
  for (const [message, topic] of [['What is an EC?', 'ec'], ['what is RERA', 'rera'], ['what is DTCP approval', 'approval'], ['explain stamp duty', 'stampduty'],
    ['what is a sale deed', 'saledeed'], ['difference between carpet area and super built up area', 'areas'], ['what is mutation', 'mutation'],
    ['what is GPA', 'gpa'], ['what is UDS', 'uds'], ['which documents should i check before buying', 'checklist'], ['what documnets should i need to verify', 'checklist'], ['how to get a home loan', 'homeloan']]) assert.equal(ask(message).topic, topic, message);
  // App questions stay with the app FAQ, and searches stay searches.
  assert.equal(ask('how do I get the EC for a property?').faq, 'ec');
  assert.equal(ask('2 bhk flats in Vijayawada under 50 lakhs').total, 1);
  assert.ok(ask('approved plots in Guntur').total > 0);
  assert.equal(ask('ready to move flats in Vijayawada').topic, undefined);

  const emi = ask('EMI for 40 lakhs at 8.5% for 20 years');
  assert.equal(emi.topic, 'emi');
  assert.match(emi.reply, /₹34,713 a month/);
  assert.match(ask('emi calculator').reply, /loan amount, interest rate/);
  assert.match(ask('1 acre in sq yards').reply, /^1 acre = 4,840 sq yd/);
  assert.match(ask('how many sq ft in a cent').reply, /^1 cent = 435\.6 sq ft/);
  assert.match(ask('200 gajam to sq ft').reply, /^200 sq yd \(gajam\) = 1,800 sq ft/);
  assert.match(ask('2 guntha to cents').reply, /= 5 cents/);

  assert.match(ask('what is the capital of France?').reply, /property assistant/);
  assert.equal(ask('asdfgh').reply, bot.botCopy.en.unknown.buyer, 'a statement that is not a question keeps the usual reply');

  // Telugu and Hindi.
  assert.equal(ask('ఈసీ అంటే ఏమిటి?').topic, 'ec');
  assert.match(ask('ఈసీ అంటే ఏమిటి?').reply, /ఎన్‌కంబ్రెన్స్/);
  assert.equal(ask('रेरा क्या है?').topic, 'rera');
  assert.match(ask('1 ఎకరం ఎన్ని గజాలు?').reply, /^1 ఎకరం = 4,840 చదరపు గజాలు/);
  assert.match(ask('1 एकड़ में कितने गज?').reply, /^1 एकड़ = 4,840 वर्ग गज/);
  assert.match(ask('40 లక్షలకు 8.5% వడ్డీతో 20 ఏళ్ల EMI').reply, /₹34,713/);
  assert.match(ask('40 लाख के लोन पर 8.5% ब्याज, 20 साल की EMI').reply, /₹34,713/);
  assert.match(ask('నువ్వు ఎవరు?').reply, /Airaa.*అసిస్టెంట్/);
  assert.match(ask('आप कौन हैं?').reply, /Airaa.*असिस्टेंट/);
  // Every general chip is understood in its own language.
  for (const lang of ['en', 'te', 'hi']) for (const chip of bot.botGeneralChips(lang)) assert.ok(ask(chip, { lang }).topic, `${lang}: ${chip}`);
  for (const lang of ['te', 'hi']) for (const t of bot.botTopics) assert.ok(t.text[lang], `${lang} ${t.id}`);
});
