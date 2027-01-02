import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash, createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createHarness } from './sqlite-harness.mjs';
import ts from 'typescript';

process.env.AGENTMART_DISABLE_PUSH_WORKER = '1';
const root = new URL('../', import.meta.url);
const source = ['src/lib/access.ts', 'src/lib/constants.ts', '../frontend/shared/property-fields.ts', '../frontend/shared/landmarks.ts', 'src/lib/landmarks-server.ts', 'src/lib/cloudinary.ts', 'src/lib/chatbot-search.ts', 'src/config/external-services.ts', 'src/lib/chatbot-ai.ts', 'src/lib/coins.ts', 'src/lib/record-views.ts', 'src/lib/seller-ratings.ts', '../frontend/shared/photo-problems.ts', 'src/lib/photo-check.ts', 'src/lib/property-register.ts', 'src/lib/legal-check.ts', 'src/lib/record-lookup.ts', '../frontend/shared/court-case.ts', 'src/lib/ecourts.ts', '../frontend/shared/register-tools.ts', 'src/lib/register-tools.ts', 'src/lib/listing-alerts.ts', 'src/lib/property-views.ts', 'src/lib/airaa-log.ts', 'src/lib/seller-activity.ts', 'src/lib/record-cache.ts', 'src/lib/buyer-events.ts', 'src/routes/buyer.ts', 'src/routes/workspace.ts', 'src/routes/research.ts'].map(file => readFileSync(new URL(file, root), 'utf8').replace(/^import [^;]*;.*\r?\n/gm, '')).join('\n');
const wrappedSource = source + '\nexport default {fetch(request,env){const path=new URL(request.url).pathname;if(path==="/_test/push")return ensureListingAlerts(env.DB).then(()=>drainListingPush(env.DB)).then(()=>Response.json({ok:true}));if(path==="/api/workspace"){const auth=async()=>request.headers.get("x-test-seller")?{userId:request.headers.get("x-test-seller"),email:"seller@example.test",displayName:"Test Seller"}:null;const handlers=createWorkspaceHandler(env,auth,{keys:JSON.parse(request.headers.get("x-test-ai")||"{}")});return handlers[request.method](request);}if(path==="/api/research")return createResearchHandler(async()=>null)(request);return createBuyerHandler(env.DB,{seller:async()=>request.headers.get("x-test-seller")?{userId:request.headers.get("x-test-seller")}:null,accountApi:"https://account.test/api/v1",documents:{bucket:env.BUCKET,key:env.DOCUMENT_KEY},register:{key:request.headers.get("x-test-register-off")?"":"test-register-key"},court:{key:request.headers.get("x-test-court-off")?"":"test-court-key"},ai:{keys:JSON.parse(request.headers.get("x-test-ai")||"{}")}})(request)}};';

const script = ts.transpileModule(wrappedSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
// The handlers run as one script without their imports, so the Node functions the purchase check uses are provided here.
Object.assign(globalThis, { createSign, readFileSync });
const persist = fileURLToPath(new URL(`outputs/buyer-tests-${crypto.randomUUID()}/`, root));
mkdirSync(persist, { recursive: true });
// Stand-ins for the free public map services, so the tests never touch the internet.
const upstream = { mode: 'ok', calls: [] };
const overpassAnswer = { elements: [{ type: 'node', id: 1, lat: 16.5201, lon: 80.4601, tags: { amenity: 'school', name: 'Test school' } }, { type: 'node', id: 2, lat: 16.525, lon: 80.465, tags: { amenity: 'hospital', name: 'Test hospital' } }] };
const mapDataAnswer = '<?xml version="1.0"?><osm version="0.6"><node id="900" lat="16.5205" lon="80.4605"><tag k="amenity" v="hospital"/><tag k="name" v="Mapped hospital"/></node></osm>';
// Stand-in for the AgentMart account service: token "buyer-token-N" is a Buyer, "seller-token" a Seller, anything else is rejected.
const accounts = {
  'buyer-token-1': { id: 'acct-buyer-1', email: 'account.buyer@example.test', name: 'Account Buyer', role: 'BUYER' },
  'buyer-token-clash': { id: 'acct-buyer-clash', email: 'one@example.test', name: 'Same Email Different Person', role: 'BUYER' },
  'seller-token': { id: 'acct-seller-1', email: 'seller.account@example.test', name: 'Account Seller', role: 'SELLER' },
};
const pushStub = { fail: false, messages: [] };
const outbound = async request => {
  const url = new URL(request.url);
  if (url.hostname === 'exp.host') {
    if (pushStub.fail) return new Response('temporary failure', { status: 503 });
    const input = await request.json();
    if (url.pathname.endsWith('getReceipts')) return Response.json({ data: { 'test-ticket': { status: 'ok' } } });
    pushStub.messages.push(input);
    return Response.json({ data: { status: 'ok', id: 'test-ticket' } });
  }
  if (url.hostname === 'api.openai.com') {
    moderation.calls.push({ path: url.pathname, key: request.headers.get('authorization'), body: await request.json() });
    return moderation.down ? new Response('limit', { status: 429 }) : Response.json({ results: [{ flagged: !!moderation.flag, categories: { sexual: false, 'violence/graphic': false, ...(moderation.flag ? { [moderation.flag]: true } : {}) } }] });
  }
  if (url.hostname === 'res.cloudinary.com') return new Response(new Uint8Array([255, 216, 255, 1]), { headers: { 'Content-Type': 'image/jpeg' } });
  if (url.hostname === 'account.test') {
    const user = accounts[(request.headers.get('authorization') || '').replace(/^Bearer /, '')];
    return user ? Response.json({ user }) : Response.json({ message: 'Unauthorized' }, { status: 401 });
  }
  if (url.hostname === 'generativelanguage.googleapis.com' || url.hostname === 'openrouter.ai' || url.hostname === 'router.huggingface.co') {
    ai.calls.push({ host: url.hostname, key: request.headers.get('authorization'), body: await request.json() });
    if (ai.busy > 0) { ai.busy--; return new Response('busy', { status: 503 }); }
    const content = ai.answer || 'Airaa test answer.';
    return ai.down.includes(url.hostname) ? new Response('limit', { status: 429 }) : Response.json({ choices: [{ finish_reason: ai.finish || 'stop', message: { content } }], usage: { total_tokens: ai.tokens ?? 0 } });
  }
  if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'play-test' });
  if (url.hostname === 'androidpublisher.googleapis.com') {
    if (request.method === 'POST') { if (play.consumeFails) return new Response('down', { status: 503 }); play.used.add(url.pathname.replace(':consume', '')); return new Response('{}'); }
    return Response.json({ purchaseState: 0, consumptionState: play.used.has(url.pathname) ? 1 : 0 });
  }
  if (url.hostname === 'indiapropertyregister.com') return registerAnswer(request, url);
  if (url.hostname === 'webapi.ecourtsindia.com') return courtAnswer(request, url);
  upstream.calls.push(url.hostname);
  if (upstream.mode === 'all-down' || (upstream.mode === 'overpass-down' && url.hostname !== 'api.openstreetmap.org')) return new Response('unavailable', { status: 503 });
  if (url.hostname === 'api.openstreetmap.org') return new Response(mapDataAnswer, { headers: { 'Content-Type': 'application/xml' } });
  return Response.json(upstream.mode === 'empty' ? { elements: [] } : overpassAnswer);
};
// Stand-in for the two AI services behind the assistant's backup.
const ai = { calls: [], down: [], busy: 0, answer: '', echoFacts: true };
// Stand-in for Google Play: which purchases have been marked as used.
const play = { used: new Set(), consumeFails: false };
// Stand-in for OpenAI's Moderation API, the last backup of the photo check.
const moderation = { calls: [], down: false, flag: '' };
// Stand-in for India Property Register (paid per call), answering with the field names its documentation shows.
const register = { calls: [] };
function registerAnswer(request, url) {
  if (request.headers.get('authorization') !== 'Bearer test-register-key') return Response.json({ error: 'api_key_required' }, { status: 401 });
  const route = url.pathname.replace('/api/v1', ''), q = url.searchParams;
  register.calls.push(`${route}${url.search}`);
  // Like the real API: a call with a place code in its path refuses any parameter it does not know, such as the state.
  if (/^\/(village|district|tehsil|city)\//.test(route) && q.has('state')) return Response.json({ error: 'unknown_parameter', message: 'Unknown parameter(s): state.' }, { status: 400 });
  const ap ={ lgd: 28, name: 'Andhra Pradesh' }, guntur = { lgd: 505, name: 'Guntur' };
  if (route === '/search' && q.get('q') === 'Rayapudi') return Response.json({ q: 'Rayapudi', villages: [
    { lgd: 111, name: 'Rayapudi', tehsil: 'Elsewhere', district: 'Krishna', state: 'Andhra Pradesh' },
    { lgd: 589123, name: 'Rayapudi', tehsil: 'Thullur', district: 'Guntur', state: 'Andhra Pradesh', pincode: '522237' }] });
  if (route === '/plot/lookup') return Response.json({ resolved_village: { lgd: 589123, name: 'Rayapudi', tehsil: 'Thullur', district: guntur }, plot_no: q.get('plot'), deeds: [{ deed_type: 'sale', parties: ['PRIVATE BUYER'] }], charges: [], court_cases: [{ case_no: 'OS 1/2020', status: 'Pending' }] });
  if (route === '/search' && q.get('q') === 'Tenali') return Response.json({ q: 'Tenali', districts: [], tehsils: [{ name: 'Tenali', district: 'Guntur', state: 'Andhra Pradesh' }], villages: [] });
  if (route === '/state/28/districts') return Response.json({ state: ap, count: 2, districts: [{ ...guntur, census2011: '548' }, { lgd: 510, name: 'Krishna' }] });
  if (route === '/search' && q.get('q') === 'Twinpur') return Response.json({ villages: [{ lgd: 71, name: 'Twinpur', tehsil: 'A', district: 'Guntur', state: 'Andhra Pradesh' }, { lgd: 72, name: 'Twinpur', tehsil: 'B', district: 'Krishna', state: 'Andhra Pradesh' }, { lgd: 73, name: 'Twinpur', tehsil: 'C', district: 'Agra', state: 'Uttar Pradesh' }] });
  if (route === '/village/589123/layers') return Response.json({ restricted_land: [], notified_land: [
    { kind: 'prohibited_22a', name: 'PRIVATE PERSON', reference: 'RC 1', detail: { holder: 'PRIVATE PERSON', authority: 'ENDOWMENTS DOCT.NO.1/2018', survey_numbers: '99, 123', notification_date: '30-10-2025' }, closed: false },
    { kind: 'prohibited_22a', name: 'OLD', detail: { survey_numbers: '123' }, closed: true }, { kind: 'prohibited_22a', name: 'OTHER', detail: { survey_numbers: '1231, 12' }, closed: false }],
    land_acquisition: [{ published_on: '2024-03-11', title: 'Road widening', survey_numbers: ['45', '46/1'] }] });
  if (route === '/district/505/rates') return Response.json({ rates: [{ land_use: 'Agricultural', median_inr: 5000000, per: 'acre' }] });
  if (route === '/search' && q.get('q') === 'Mysuru') return Response.json({ districts: [{ name: 'Mysuru', state: 'Karnataka' }], tehsils: [], villages: [{ lgd: 5, name: 'Mysuru', tehsil: 'X', district: 'Guntur', state: 'Andhra Pradesh' }] });
  if (route === '/state/29/districts') return Response.json({ districts: [{ lgd: 545, name: 'Mysuru' }] });
  if (route === '/auctions' && (q.get('district') === '545' || q.get('state') === '29')) return Response.json({ auctions: [{ id: 'baanknet:2', title: 'Plot in Karnataka' }] });
  if (route === '/rera/project' && q.get('state') === '29' && q.get('reg_no') === 'PRM/KA/RERA/1251/446/PR/171015/000419') return Response.json({ reg_no: q.get('reg_no'), name: 'Mysuru Heights', promoter: 'Test Promoter', district: { lgd: 545, name: 'Mysuru' } });
  if (route === '/rera/agents' && q.get('reg_no')?.startsWith('A0')) return Response.json({ agent: { reg_no: q.get('reg_no'), name: 'Test Realty', district: guntur, address: 'PRIVATE ADDRESS', valid_to: q.get('reg_no') === 'A0OLD1' ? '2020-01-01' : '2099-01-01', other: {} } });
  if (route === '/building-plans/lookup' && q.get('no') === 'B.P. No. 1/2016') return Response.json({ plans: [{ status: 'Building approval granted', building_type: null, document_kind: 'Building plan approval', owner: 'PRIVATE PERSON', address: 'PRIVATE ADDRESS', locality: 'Plot 19', approved_on: '2020-09-04' }] });
  if (route === '/tax/lookup' && q.get('id') === '1046000001') return Response.json({ note: 'The city\'s tax record, not proof of title.', properties: [{ city: { name: 'Guntur' }, address: 'PRIVATE ADDRESS', usage: 'residential', assessee: 'PRIVATE PERSON', annual_tax: 13880, dues: null, as_of: '2026-11-06' }] });
  if (route === '/cities') return Response.json({ cities: [{ code: '1', name: 'East Testpur', properties: 5 }, { code: '2', name: 'Greater Testpur', properties: 50 }] });
  if (route === '/city/2/societies') return Response.json({ societies: [{ slug: 'a', name: 'Test Residency', flats: 53 }] });
  if (route === '/search') return Response.json({ villages: [], districts: [] });
  if (route === '/rera/project' && q.get('state') === '28' && q.get('reg_no') === 'P02200012345') return Response.json({ project: { reg_no: 'P02200012345', name: 'Test Towers', promoter: { name: 'Test Builders' }, status: 'Ongoing', district: guntur, url: '/rera/andhra-pradesh/P02200012345' } });
  if (route === '/village/589123/rates') return Response.json({ rates: [{ land_use: 'Residential', rate_inr: 12000, per: 'sq yd', year: '2025', source: 'IGRS AP' }] });
  if (route === '/village/589123/plots' && q.get('plot') === '123/2B') return Response.json({ query: '123/2B', related: [{ ipr_id: 'P0000000000000001', plot_no: '123/1' }, { ipr_id: 'P0000000000000123', plot_no: '123' }], subdivision: { asked: '123/2B', status: 'land_record_not_read', parent_ipr_id: 'P0000000000000123' } });
  if (route === '/village/589123/plots' && q.get('plot') === '123/2A') return Response.json({ matches: [{ ipr_id: 'P0123456789ABCDEF', plot_no: '123/2A' }] });
  if (route === '/plot/P0123456789ABCDEF') return Response.json({ plot_no: '123/2A', holders: [{ name: 'Test Holder', relation: 'S/o Test Parent', share: '1/1', area: { value: 0.5, unit: 'acre' }, contacts_masked: '98XXXX4321' }],
    mutations: [{ type: 'Sale', date: '2020-01-02' }], deeds: [{ deed_type: 'Sale deed', doc_date: '2019-12-30', parties: ['PRIVATE PERSON'] }], charges: [], court_cases: register.case ? [{ title: 'PRIVATE PERSON vs State', court: 'Civil Court, Guntur', status: 'PENDING', next_hearing: '2027-01-04' }] : [], restricted_land: [{ kind: 'prohibited_22a', name: 'PRIVATE PERSON' }], freshness: { read_on: '2026-11-01' }, url: '/plot/P0123456789ABCDEF' });
  if (route === '/auctions' && q.get('district') === '505') return Response.json({ auctions: [{ id: 'baanknet:1', title: 'House at Brodipet', reserve_price_inr: 2500000, emd_inr: 250000, auction_date: '2026-12-30', issuer: 'Test Bank' }] });
  // Answers for the "All government records" tools, with people's details that must never reach the apps.
  if (route === '/rera/projects' && q.get('district') === '505') return Response.json({ projects: [{ reg_no: 'P02200012345', name: 'Test Towers', promoter: { name: 'Test Builders' }, contact_person: 'PRIVATE PERSON', contact_phone: '9876543210', district: guntur }] });
  if (route === '/village/589123' && q.get('geometry') === 'geojson') return Response.json({ lgd: 589123, name: 'Rayapudi', pincode: '522237', boundary: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[80.5, 16.5], [80.6, 16.5], [80.6, 16.6], [80.5, 16.5]]] } } });
  if (route === '/deeds/lookup' && q.get('ref') === 'SVN-1-01673-2016-17') return Response.json({ deed: { doc_no: '1673', year: 2016, deed_type: 'Sale', consideration_inr: 500000, parties: [{ name: 'PRIVATE PERSON', role: 'claimant' }], executant: 'PRIVATE PERSON', remarks: 'Sold by PRIVATE PERSON S/o PRIVATE PARENT', schedule: { survey_no: '123/2A', village: 'Rayapudi' } } });
  if (route === '/account') return Response.json({ account: { email: 'private@example.test', name: 'PRIVATE PERSON' }, balance_inr: 100, calls_remaining: 250 });
  if (route === '/refresh' && request.method === 'POST') { register.posts = [...(register.posts || []), route]; return Response.json({ id: 'r_1', status: 'queued' }); }
  return Response.json({ error: 'not_found' }, { status: 404 });
}
// Stand-in for eCourtsIndia (paid per call).
const court = { calls: [] };
function courtAnswer(request, url) {
  if (request.headers.get('authorization') !== 'Bearer test-court-key') return Response.json({ error: { code: 'INVALID_TOKEN' } }, { status: 401 });
  court.calls.push(url.pathname);
  if (url.pathname === '/api/partner/v2/search') {
    court.query = Object.fromEntries(url.searchParams);
    return Response.json({ data: { totalHits: 12, results: [{ cnr: 'APGN010001232024', courtCode: 'APGN01', caseType: 'OS', caseStatus: 'PENDING', filingDate: '2024-02-01', petitioners: ['Asha Example'], respondents: ['Example Estates'], judges: ['Judge Example'], petitionerAdvocates: ['Adv. Example'], actsAndSections: ['Transfer of Property Act - Section 54'], caseCategory: 'LAND MATTERS' }],
      enumDescriptions: { enumLookup: { caseType: { OS: 'Original Suit' }, courtCode: { APGN01: 'District Court, Guntur' } } } } });
  }
  if (!['APGN010001232024', court.found].includes(url.pathname.split('/').pop())) return Response.json({ error: { code: 'CASE_NOT_FOUND' } }, { status: 404 });
  return Response.json({ data: { courtCaseData: { cnr: 'APGN010001232024', courtName: 'Civil Court, Guntur', district: 'Guntur', state: 'Andhra Pradesh', caseTypeRaw: 'O.S.', caseStatus: 'PENDING', filingDate: '2024-02-01', nextHearingDate: '2027-01-04T00:00:00', purpose: 'Evidence',
    petitioners: ['Asha Example', ' '], respondents: ['Example Estates'], caseNumber: '202400001232024', filingNumber: '145/2024', registrationNumber: '123/2024', actsAndSections: 'Transfer of Property Act | Section 54', firstHearingDate: '2024-03-01',
    judgmentOrders: [{ orderDate: '2026-11-02', orderType: 'FINAL_ORDER', orderUrl: 'x.pdf' }], judges: [], petitionerAdvocates: ['Adv. Example'], courtNo: 2, contestedStatus: 'UNCONTESTED', caseCategoryFacetPath: 'Civil/Land', caseDurationDays: 929, iaCount: 0, lastHearingDate: '2026-11-02',
    firDetails: { caseNumber: '273', policeStation: 'Thullur', year: '2018' }, linkCases: [], taggedMatters: [{ type: 'Case Number', caseNumber: 'IA/5/2024' }],
    businessOnDateEntries: [{ date: '2024-03-01', business: '--' }, { date: '2026-11-02', business: 'Heard.\n Put up  on date fixed' }],
    historyOfCaseHearings: [{ judge: 'Judge Example', hearingDate: '2024-03-01', purposeOfListing: 'Appearance' }, { hearingDate: '2026-11-02', purposeOfListing: 'Evidence' }], interimOrders: [{ orderDate: '2024-03-01', description: 'COPY OF ORDER' }] } } });
}
const startHarness = () => createHarness(persist + '/test.sqlite', script, outbound);
let mf, db, account, second;
let chatCalls = 0;
async function unlockFree(token, propertyId) {
  const hash = createHash('sha256').update(token).digest('hex');
  const buyer = await db.prepare('SELECT user_id FROM buyer_sessions WHERE token_hash=?').bind(hash).first();
  if (!buyer || !propertyId) return;
  await call('coins', { token });
  await db.prepare("INSERT INTO buyer_coin_ledger(id,user_id,delta,reason,ref,created) VALUES(?,?,0,'chat-unlock',?,'2026-01-01T00:00:00Z')").bind(randomUUID(), buyer.user_id, propertyId).run();
}
async function call(path, { method = 'GET', token, body, headers, unpaid = false } = {}) {
  // Starting a chat is paid for first (enquiries/unlock, tested on its own below), so other tests get the property unlocked for free.
  if (path === 'enquiries' && method === 'POST' && token && !unpaid) await unlockFree(token, body?.propertyId);
  // Each chat call gets its own address, so the per-address AI limit only counts the test that sets it.
  if (headers === undefined) headers = path === 'chat' ? { 'x-test-ai': JSON.stringify({ gemini: 'g-key' }), 'cf-connecting-ip': `10.${Math.floor(++chatCalls / 65536) % 256}.${Math.floor(chatCalls / 256) % 256}.${chatCalls % 256}` } : {};
  const response = await mf.dispatchFetch(`http://localhost:5173/api/buyer/${path}`, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, headers: response.headers, data: response.status === 204 ? null : await response.json() };
}
const credentials = { name: 'Buyer One', email: 'one@example.test', password: 'a-long-test-password-123' };
before(async () => {
  mf = startHarness();
  db = mf.db;
  for (const file of ['scripts/sql/bootstrap-seller.sql', '../frontend/shared/seller-lib/render-schema.sql']) {
    const sql = readFileSync(new URL(file, root), 'utf8').replace(/^--.*$/gm, '').replaceAll('--> statement-breakpoint', '');
    await db.batch(sql.split(';').map(s => s.trim()).filter(Boolean).map(s => db.prepare(s)));
  }
  const property = { title: 'Public plot', type: 'Plot', purpose: 'Sale', price: 1000000, area: 200, unit: 'sq yd', city: 'Guntur', village: 'Test village', phone: '9876543210', published: true, status: 'Available', assignedTo: 'agent-one', phone: '9999999999', confidential: 'PRIVATE', description: 'Public description', bhk: 3, district: 'Guntur', mandal: 'Test mandal', plotCode: 'TEST-PLOT', road: 12, lat: 16.52, lon: 80.46, geoConfirmed: true, insights: { projectName: 'Public project', carpetArea: 850, landUse: 'Residential', amenities: ['Water', 'Power'], phone: '9999999999', privateNotes: 'PRIVATE' }, privateNotes: 'PRIVATE', checkStatus: { title: 'Private review' } };
  const insert = (id, kind, payload) => db.prepare('INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,?,?,1,?,?)').bind(id, 'seller-one', kind, JSON.stringify(payload), '2026-11-24T00:00:00Z', '2026-11-24T00:00:00Z');
  await db.batch([insert('public-one', 'property', property), insert('public-two', 'property', { ...property, title: 'Second listing', geoConfirmed: false }), insert('private-one', 'property', { ...property, published: false }), insert('sold-one', 'property', { ...property, status: 'Sold' }), insert('private-document', 'document', { objectKey: 'secret', filename: 'deed.pdf' })]);
  account = (await call('auth/register', { method: 'POST', body: credentials })).data;
  second = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Buyer Two', email: 'two@example.test' } })).data;
  assert.ok(account.token); assert.ok(second.token);
});
after(async () => { await mf?.dispose(); });

test('health confirms the buyer migration exists', async () => {
  assert.equal((await call('health')).status, 200);
});
test('published listings are exposed with public fields only; sold ones carry a Sold status and stay out of search', async () => {
  const result = await call('listings');
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.listings.map(p => p.id).sort(), ['public-one', 'public-two', 'sold-one']);
  assert.equal(result.data.listings.find(p => p.id === 'sold-one').status, 'Sold');
  assert.equal(result.data.listings.find(p => p.id === 'public-one').status, 'Available');
  assert.equal(result.data.listings[0].locality, 'Test village');
  for (const field of ['phone', 'workspace_id', 'assignedTo', 'confidential', 'objectKey']) assert.equal(result.data.listings[0][field], undefined);
  const details = result.data.listings[0];
  assert.equal(details.bedrooms, 3); assert.equal(details.plotCode, 'TEST-PLOT'); assert.equal(details.insights.projectName, 'Public project'); assert.equal(details.insights.carpetArea, 850);
  assert.equal(details.insights.phone, undefined); assert.equal(details.insights.privateNotes, undefined); assert.equal(details.privateNotes, undefined); assert.equal(details.checkStatus, undefined);
  assert.deepEqual(details.amenities, ['Water', 'Power']); assert.equal(details.latitude, 16.52); assert.equal(result.data.listings[1].latitude, undefined);
  assert.equal((await call('listings?limit=1')).data.nextOffset, 1);
  assert.equal((await call('listings?limit=1&offset=1')).data.nextOffset, 2);
  assert.equal((await call('listings?limit=1&offset=2')).data.nextOffset, null);
  assert.equal((await call('listings?limit=-1')).status, 400);
});
// Airaa is paid in coins, so these tests use a signed-in buyer with coins.
// Airaa is paid in coins. The suite's shared buyer account is topped up for each test (no extra sign-ups, which the limit counts).
async function coinBuyer(_unused, coins = 50) {
  await call("coins", { token: account.token });
  const id = (await db.prepare("SELECT id FROM buyer_users WHERE email=?").bind(credentials.email).first()).id;
  await db.prepare("INSERT OR REPLACE INTO buyer_coin_accounts(user_id,balance) VALUES(?,?)").bind(id, coins).run();
  return account.token;
}


test('every Airaa exchange is saved in the database', async () => {
  const chatToken = await coinBuyer("coin-buyer@example.test");
  const sent = await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'plots in Guntur under 20 lakhs', role: 'buyer', lang: 'en' } });
  assert.equal(sent.status, 200);
  const rows = (await db.prepare("SELECT role,lang,message,reply,source,answered,listing_count FROM airaa_messages WHERE message=?").bind('plots in Guntur under 20 lakhs').all()).results;
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].role, rows[0].lang, rows[0].source, Number(rows[0].answered)], ['buyer', 'en', 'ai', 1]);
  assert.equal(rows[0].reply, sent.data.reply);
});

test('a cleared Airaa conversation is saved in the database with status deleted', async () => {
  const messages = [{ from: 'bot', text: 'Hello!' }, { from: 'user', text: 'plots in Lucky Lane' }, { from: 'bot', text: 'No match.' }, { from: 'system', text: 'ignored' }, { from: 'user', text: '   ' }];
  const cleared = await call('chat/delete', { method: 'POST', body: { role: 'buyer', messages } });
  assert.equal(cleared.status, 200);
  assert.deepEqual(cleared.data, { saved: true });
  const rows = (await db.prepare("SELECT role,status,message_count,messages FROM airaa_chats WHERE role='buyer' AND messages LIKE ?").bind('%plots in Lucky Lane%').all()).results;
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].role, rows[0].status, Number(rows[0].message_count)], ['buyer', 'deleted', 3]);
  assert.deepEqual(JSON.parse(rows[0].messages), [{ from: 'bot', text: 'Hello!' }, { from: 'user', text: 'plots in Lucky Lane' }, { from: 'bot', text: 'No match.' }]);
  // A conversation with nothing to keep is not saved, and the request still succeeds.
  assert.deepEqual((await call('chat/delete', { method: 'POST', body: { role: 'seller', messages: [{ from: 'bot', text: '' }] } })).data, { saved: false });
});

test('the assistant finds only published listings for the search Gemini picks, and answers app questions for a signed-in buyer', async () => {
  const chatToken = await coinBuyer("coin-buyer@example.test", 500);
  ai.answer = JSON.stringify({ reply: 'Here are plots in Guntur under 20 lakhs.', search: { city: 'Guntur', type: 'Plot', maxPrice: 2000000 } });
  const found = await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'plots in Guntur under 20 lakhs' } });
  assert.equal(found.status, 200);
  assert.equal(found.data.reply, 'Here are plots in Guntur under 20 lakhs.');
  assert.deepEqual(found.data.listings.map(p => p.id).sort(), ['public-one', 'public-two']);
  assert.equal(found.data.total, 2);
  assert.equal(found.data.query.city, 'Guntur'); assert.equal(found.data.query.maxPrice, 2000000);
  for (const field of ['phone', 'contact', 'workspace_id', 'confidential', 'description']) assert.equal(found.data.listings[0][field], undefined);
  // A follow-up sends the earlier search to Gemini, which returns the search with the earlier city kept.
  ai.answer = JSON.stringify({ reply: 'Plots in Guntur under 5 lakhs.', search: { city: 'Guntur', type: 'Plot', maxPrice: 500000 } });
  const refined = await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'under 5 lakhs', context: found.data.query } });
  assert.equal(refined.data.query.city, 'Guntur', 'a follow-up keeps the earlier city');
  assert.equal(refined.data.ai, true, 'Gemini writes the reply to a follow-up too');
  assert.match(JSON.stringify(ai.calls.at(-1).body.messages[0]), /The previous search was .*Guntur/);
  assert.match(JSON.stringify(ai.calls.at(-1).body.messages[0]), /start a new search with only the fields the person actually mentioned/, 'Gemini is told not to carry filters into a new search');
  // A new place name with the earlier price limit: Gemini is told the earlier search is only for follow-ups.
  ai.answer = JSON.stringify({ reply: 'Properties in Hyderabad.', search: { city: 'Hyderabad' } });
  const newPlace = await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'HYderabad', context: refined.data.query } });
  assert.equal(newPlace.data.query.maxPrice, undefined, 'a new place does not keep the earlier price limit');
  // A search with no match says so, instead of pointing at cards that are not there.
  ai.answer = JSON.stringify({ reply: 'Here they are.', search: { city: 'Tenali', type: 'Plot' } });
  const none = await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'plots in Tenali' } });
  assert.equal(none.data.total, 0); assert.deepEqual(none.data.listings, []);
  assert.equal(none.data.reply, 'No published listing matches that search yet. Try a wider price range or another area.', 'a search with no match gets the server reply, not Gemini\'s claim');
  // Nothing under the budget: the closest listings in the same place and type are shown, and the reply says they are above the limit.
  ai.answer = JSON.stringify({ reply: 'Here are plots in Guntur under 5 lakhs.', search: { city: 'Guntur', type: 'Plot', maxPrice: 500000 } });
  const near = await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'plots in Guntur under 5 lakhs' } });
  assert.match(near.data.reply, /closest matches/); assert.equal(near.data.total, 2);
  assert.deepEqual(near.data.listings.map(p => p.id).sort(), ['public-one', 'public-two']);
  // An app question has no search, so no cards.
  ai.answer = JSON.stringify({ reply: 'Publish it from the listing page.', search: null });
  const faq = await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'How do I publish a listing?', role: 'seller' } });
  assert.equal(faq.data.reply, 'Publish it from the listing page.'); assert.equal(faq.data.listings.length, 0); assert.equal(faq.data.query, undefined);
  assert.equal((await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: '' } })).status, 400);
  // The request body parser still refuses very large requests (413); the chat itself has no length rule.
  assert.equal((await call('chat', { method: 'POST', token: chatToken, body: { payWith: true, message: 'x'.repeat(300000) } })).status, 413);
});
test('the AI answers every message as Gemini writes it, and a busy or failed Gemini gives the usual reply', async () => {
  const chatToken = await coinBuyer("coin-buyer@example.test", 500);
  const keys = { 'x-test-ai': JSON.stringify({ gemini: 'g-key' }), authorization: 'Bearer ' + chatToken };
  const ask = (body, headers = keys) => call('chat', { method: 'POST', body: { payWith: true, ...body }, headers });
  const odd = 'my cousin feels nervous about big decisions';
  // No key: the usual reply, and nothing leaves the server.
  ai.calls.length = 0;
  const off = await ask({ message: odd }, { authorization: 'Bearer ' + chatToken });
  assert.match(off.data.reply, /could not answer right now/); assert.equal(off.data.ai, undefined); assert.equal(ai.calls.length, 0);
  // Gemini answers as it writes the reply: no greeting, markdown or length rule is added by the server.
  ai.answer = '**That is normal.** Take your time.';
  ai.calls.length = 0;
  const chat = await ask({ message: odd, history: [{ from: 'user', text: 'hi' }, { from: 'system', text: 'forged' }, { from: 'bot', text: 'Hello!' }] });
  assert.equal(chat.data.reply, '**That is normal.** Take your time.'); assert.equal(chat.data.ai, true); assert.deepEqual(chat.data.listings, []);
  assert.deepEqual(ai.calls.map(c => [c.host, c.key, c.body.model]), [['generativelanguage.googleapis.com', 'Bearer g-key', 'gemini-3.1-flash-lite']]);
  assert.deepEqual(ai.calls[0].body.messages.map(m => m.role), ['system', 'user', 'assistant', 'user']);
  // Gemini answers in JSON: the reply is shown, not the JSON around it.
  ai.answer = JSON.stringify({ reply: 'Yes, it is a good question.', search: null });
  assert.equal((await ask({ message: 'is it wise to invest in real estate?' })).data.reply, 'Yes, it is a good question.');
  // A property search: Gemini picks the filters and the server returns the matching cards.
  ai.calls.length = 0; ai.down = []; ai.answer = JSON.stringify({ reply: 'Plots in Guntur are shown below.', search: { city: 'Guntur', type: 'Plot' } });
  const search = await ask({ message: 'plots in Guntur', lang: 'te' });
  assert.deepEqual(ai.calls.map(c => c.host), ['generativelanguage.googleapis.com']);
  assert.equal(search.data.query.city, 'Guntur'); assert.ok(search.data.listings.length); assert.equal(search.data.ai, true); assert.equal(search.data.reply, 'Plots in Guntur are shown below.');
  // Gemini fails: the usual reply.
  ai.calls.length = 0; ai.down = ['generativelanguage.googleapis.com'];
  const down = await ask({ message: odd }); assert.equal(down.status, 200); assert.match(down.data.reply, /could not answer right now/);
  // A busy Gemini (503) gives the usual reply; there is no retry.
  ai.calls.length = 0; ai.down = []; ai.busy = 1;
  const busy = await ask({ message: odd }); assert.equal(busy.data.ai, undefined); assert.match(busy.data.reply, /could not answer right now/);
  assert.equal(ai.calls.length, 1);
  ai.busy = 0; ai.answer = 'Sure.';
});
test('registration validates credentials and normalizes email', async () => {
  assert.equal((await call('auth/register', { method: 'POST', body: { ...credentials, email: 'ONE@EXAMPLE.TEST' } })).status, 409);
  assert.equal((await call('auth/register', { method: 'POST', body: { ...credentials, email: 'invalid' } })).status, 400);
  assert.equal((await call('auth/register', { method: 'POST', body: { ...credentials, password: 'short' } })).status, 400);
  const row = await db.prepare('SELECT * FROM buyer_users WHERE id=?').bind(account.user.id).first();
  assert.notEqual(row.password_hash, credentials.password);
  assert.equal(row.password_hash.length, 64);
  const stored = await db.prepare('SELECT token_hash FROM buyer_sessions WHERE user_id=?').bind(account.user.id).first();
  assert.notEqual(stored.token_hash, account.token);
});
test('login rejects wrong passwords and authenticates valid credentials', async () => {
  assert.equal((await call('auth/login', { method: 'POST', body: { ...credentials, password: 'wrong-password-long' } })).status, 401);
  const result = await call('auth/login', { method: 'POST', body: credentials });
  assert.equal(result.status, 200); assert.equal(result.data.user.id, account.user.id);
  assert.equal((await call('auth/me', { token: result.data.token })).data.user.email, credentials.email);
});
test('account endpoints require a valid session', async () => {
  assert.equal((await call('state')).status, 401);
  assert.equal((await call('state', { token: 'a'.repeat(64) })).status, 401);
  assert.equal((await call('auth/me', { token: account.token })).data.user.id, account.user.id);
});
test('state persists, rejects stale writes, and is isolated between accounts', async () => {
  const state = { saved: ['public-one'], compared: ['public-one'], drafts: [{ id: 'draft-one', propertyId: 'public-one', message: 'Questions', created: new Date().toISOString() }], version: 0 };
  assert.equal((await call('state', { method: 'PUT', token: account.token, body: state })).data.version, 1);
  assert.equal((await call('state', { method: 'PUT', token: account.token, body: state })).status, 409);
  assert.deepEqual((await call('state', { token: account.token })).data.saved, ['public-one']);
  assert.deepEqual((await call('state', { token: second.token })).data.saved, []);
  assert.equal((await call('state', { method: 'PUT', token: account.token, body: { ...state, compared: ['1','2','3','4'], version: 1 } })).status, 400);
});
test('enquiries arrive in the correct seller workspace without exposing private seller fields', async () => {
  const payload = { propertyId: 'public-one', message: 'Can I arrange a visit?', requestId: 'request-one' };
  const result = await call('enquiries', { method: 'POST', token: account.token, body: payload });
  assert.equal(result.status, 201);
  const seller = await db.prepare('SELECT * FROM seller_records WHERE id=?').bind(result.data.id).first();
  const enquiry = JSON.parse(seller.payload);
  assert.equal(seller.workspace_id, 'seller-one'); assert.equal(seller.kind, 'enquiry');
  assert.equal(enquiry.assignedTo, 'agent-one'); assert.equal(enquiry.name, credentials.name);
  assert.equal(enquiry.messages[0].body, payload.message);
  assert.equal((await call('enquiries', { method: 'POST', token: account.token, body: payload })).data.id, result.data.id);
  const inbox = (await call('enquiries', { token: account.token })).data.enquiries;
  assert.equal(inbox.length, 1); assert.equal(inbox[0].message, payload.message); assert.equal(inbox[0].note, undefined);
  assert.equal((await call('enquiries', { token: second.token })).data.enquiries.length, 0);
  assert.equal((await call('enquiries', { method: 'POST', token: account.token, body: { ...payload, propertyId: 'public-two' } })).status, 409);
});
test('a seller reply, acceptance and follow-up reach the buyer, but private notes stay private', async () => {
  const row = await db.prepare("SELECT id,payload FROM seller_records WHERE kind='enquiry'").first();
  const enquiry = JSON.parse(row.payload), later = new Date(Date.now() + 1000).toISOString();
  enquiry.messages.push({ body: 'Yes, Saturday at 11 works.', sender: 'seller-user-1', at: later });
  Object.assign(enquiry, { status: 'Accepted', stage: 'Visit planned', nextAt: later, note: 'PRIVATE negotiating note', history: [{ stage: 'x', actor: 'seller', at: later, note: 'PRIVATE history' }] });
  await db.prepare('UPDATE seller_records SET payload=?,updated=? WHERE id=?').bind(JSON.stringify(enquiry), later, row.id).run();
  const seen = (await call('enquiries', { token: account.token })).data.enquiries[0];
  assert.deepEqual(seen.messages.map(m => m.from), ['buyer', 'seller']);
  assert.equal(seen.messages[1].body, 'Yes, Saturday at 11 works.');
  assert.equal(seen.status, 'Accepted'); assert.equal(seen.followUp, later); assert.equal(seen.updated, later);
  assert.ok(!JSON.stringify(seen).includes('PRIVATE'));
  assert.equal((await call('enquiries', { token: second.token })).data.enquiries.length, 0);
});
test('enquiries reject unavailable properties and invalid messages', async () => {
  for (const id of ['private-one', 'sold-one', 'missing', 'private-document']) assert.equal((await call('enquiries', { method: 'POST', token: account.token, body: { propertyId: id, message: 'Question', requestId: id } })).status, 404);
  assert.equal((await call('enquiries', { method: 'POST', token: account.token, body: { propertyId: 'public-one', message: ' ', requestId: 'empty' } })).status, 400);
});
const mirrors = 5; // every Overpass mirror is asked at once, so one search = 5 requests
const lm = (id, radius) => call(`landmarks?id=${id}&radius=${radius}`);
test('landmarks are fetched once, saved, and then served without asking the free map servers again', async () => {
  upstream.mode = 'ok'; upstream.calls.length = 0;
  const first = await lm('public-one', 1000);
  assert.equal(first.status, 200); assert.equal(first.data.cached, false); assert.match(first.data.source, /overpass|mail.ru/);
  assert.deepEqual(first.data.places.map(p => [p.name, p.category]), [['Test school', 'school'], ['Test hospital', 'hospital']]);
  assert.equal(upstream.calls.length, mirrors);
  const second = await lm('public-one', 1000);
  assert.equal(second.data.cached, true); assert.deepEqual(second.data.places, first.data.places);
  assert.equal(upstream.calls.length, mirrors, 'the second visitor causes no request to the free servers');
  const saved = await db.prepare("SELECT workspace_id, kind FROM seller_records WHERE id='lm_public-one_1000'").first();
  assert.deepEqual({ ...saved }, { workspace_id: 'seller-one', kind: 'landmarks' });
  assert.deepEqual((await call('listings')).data.listings.map(p => p.id).sort(), ['public-one', 'public-two', 'sold-one'], 'saved landmarks are not listings');
  assert.equal((await lm('public-one', 3000)).data.cached, false, 'each distance is a separate search');
  assert.equal(upstream.calls.length, mirrors * 2);
});
test('an old copy, or a moved pin, is fetched again', async () => {
  upstream.mode = 'ok';
  const row = await db.prepare("SELECT payload FROM seller_records WHERE id='lm_public-one_1000'").first();
  await db.prepare("UPDATE seller_records SET payload=? WHERE id='lm_public-one_1000'").bind(JSON.stringify({ ...JSON.parse(row.payload), fetchedAt: new Date(Date.now() - 8 * 86400000).toISOString() })).run();
  upstream.calls.length = 0;
  assert.equal((await lm('public-one', 1000)).data.cached, false); assert.equal(upstream.calls.length, mirrors);
  assert.equal((await lm('public-one', 1000)).data.cached, true);
  await db.prepare("UPDATE seller_records SET payload=json_set(payload,'$.lat',16.53) WHERE id='public-one'").run();
  assert.equal((await lm('public-one', 1000)).data.cached, false, 'the saved copy belongs to the old pin');
  await db.prepare("UPDATE seller_records SET payload=json_set(payload,'$.lat',16.52) WHERE id='public-one'").run();
});
test('when Overpass is unreachable the OpenStreetMap map-data service answers instead', async () => {
  upstream.mode = 'overpass-down'; upstream.calls.length = 0;
  const result = await lm('public-one', 5000);
  assert.equal(result.status, 200); assert.equal(result.data.source, 'api.openstreetmap.org');
  assert.deepEqual(result.data.places.map(p => p.name), ['Mapped hospital']);
  assert.equal(upstream.calls.filter(host => host.includes('overpass') || host.includes('mail.ru')).length, mirrors, 'all Overpass mirrors were tried');
  assert.equal(upstream.calls.filter(host => host === 'api.openstreetmap.org').length, 4, 'a 5 km area is requested as four smaller boxes');
});
test('a search that fails everywhere reports an error, saves nothing, and is not repeated for two minutes', async () => {
  await db.prepare("DELETE FROM seller_records WHERE id='lm_public-one_5000'").run();
  upstream.mode = 'all-down'; upstream.calls.length = 0;
  const failed = await lm('public-one', 5000);
  assert.equal(failed.status, 502); assert.match(failed.data.error, /not answering/);
  assert.equal(await db.prepare("SELECT id FROM seller_records WHERE id='lm_public-one_5000'").first(), null);
  const calls = upstream.calls.length; assert.ok(calls > 0);
  const again = await lm('public-one', 5000);
  assert.equal(again.status, 503); assert.equal(upstream.calls.length, calls, 'no new requests during the pause');
  upstream.mode = 'ok';
});
test('only published listings with a confirmed pin can be searched, at one of the offered distances', async () => {
  upstream.calls.length = 0;
  for (const id of ['private-one', 'sold-one', 'missing', 'private-document', 'public-two']) assert.equal((await lm(id, 1000)).status, 404, id);
  for (const radius of [2000, 0, 'x']) assert.equal((await lm('public-one', radius)).status, 400, String(radius));
  assert.equal((await lm('bad%20id', 1000)).status, 400);
  assert.equal(upstream.calls.length, 0, 'rejected requests never reach the free servers');
});
test('saved landmarks stay out of the seller workspace data', async () => {
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO seller_workspaces(id,name,created) VALUES('seller-one','Test workspace','2026-11-24T00:00:00Z')"),
    db.prepare("INSERT OR IGNORE INTO seller_members(workspace_id,user_id,email,name,role,active,joined) VALUES('seller-one','owner-one','owner@example.test','Owner One','owner',1,'2030-01-01T00:00:00Z')"),
  ]);
  const response = await mf.dispatchFetch('http://localhost:5173/api/workspace', { headers: { 'x-test-seller': 'owner-one' } });
  const data = await response.json(); assert.equal(response.status, 200);
  const kinds = new Set(data.records.map(r => r.kind));
  assert.ok(kinds.has('property') && kinds.has('enquiry'), 'the seller still sees their own records');
  assert.ok(!kinds.has('landmarks'), 'landmark copies are not part of the seller workspace');
  assert.ok((await db.prepare("SELECT count(*) n FROM seller_records WHERE kind='landmarks'").first()).n > 0, 'and they do exist in the database');
});
test('original documents: request, seller approval, protected view, expiry, revoke and the view log', async () => {
  const seller = async (body) => { const r = await mf.dispatchFetch('http://localhost:5173/api/workspace', { method: body ? 'POST' : 'GET', headers: { 'x-test-seller': 'owner-one', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, data: await r.json() }; };
  // A stored original: encrypted exactly the way the seller upload does it.
  const bytes = Uint8Array.from([137, 80, 78, 71, 1, 2, 3, 4, 5, 6]);
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(mf.documentKey), c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  await mf.bucket.put('seller-one/doc-1', await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  await db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES('doc-1','seller-one','document',?,1,'2030-01-01T00:00:00Z','2030-01-01T00:00:00Z')").bind(JSON.stringify({ propertyId: 'public-one', filename: 'title.png', label: 'Title deed', mime: 'image/png', size: bytes.length, objectKey: 'seller-one/doc-1', iv: btoa(String.fromCharCode(...iv)) })).run();
  const before = await call('properties/public-one/documents', { token: account.token });
  assert.equal(before.status, 200); assert.equal(before.data.status, 'none'); assert.equal(before.data.count, 1); assert.deepEqual(before.data.documents, [], 'names stay hidden until approved');
  assert.equal((await call('documents/doc-1/file', { token: account.token })).status, 403, 'no viewing without approval');
  assert.equal((await call('documents/doc-1/file')).status, 401, 'sign-in is required');
  assert.equal((await call('properties/public-one/document-requests', { method: 'POST', token: account.token, body: {} })).status, 201);
  assert.equal((await call('properties/public-one/document-requests', { method: 'POST', token: account.token, body: {} })).data.status, 'Pending', 'asking twice does not create a second request');
  assert.equal((await call('properties/private-one/documents', { token: account.token })).status, 404, 'unpublished properties are not reachable');
  let records = (await seller()).data.records;
  const asked = records.filter(r => r.kind === 'docaccess');
  assert.equal(asked.length, 1); assert.equal(asked[0].buyerName, 'Buyer One'); assert.equal(asked[0].status, 'Pending');
  assert.equal((await call('documents/doc-1/file', { token: second.token })).status, 403, 'another buyer is not covered by this approval');
  assert.equal((await seller({ action: 'docaccess', id: asked[0].id, version: asked[0].version, decision: 'approve', hours: 24 })).status, 200);
  const approved = await call('properties/public-one/documents', { token: account.token });
  assert.equal(approved.data.status, 'Approved'); assert.equal(approved.data.documents[0].label, 'Title deed');
  const opened = await call('documents/doc-1/file', { token: account.token });
  assert.equal(opened.status, 200); assert.equal(opened.data.viewer, 'Buyer One'); assert.deepEqual([...Uint8Array.from(atob(opened.data.data), c => c.charCodeAt(0))], [...bytes], 'the original comes back unchanged');
  assert.equal((await call('documents/doc-1/file', { token: second.token })).status, 403, 'the second buyer still cannot view');
  records = (await seller()).data.records;
  const views = records.filter(r => r.kind === 'docview');
  assert.equal(views.length, 1); assert.equal(views[0].buyerName, 'Buyer One'); assert.equal(views[0].label, 'Title deed');
  const live = records.find(r => r.kind === 'docaccess');
  assert.equal((await seller({ action: 'docaccess', id: live.id, version: live.version, decision: 'revoke' })).status, 200);
  assert.equal((await call('documents/doc-1/file', { token: account.token })).status, 403, 'revoked access stops viewing at once');
  // An approval that ran out behaves like no approval, and the buyer may ask again.
  const revoked = (await seller()).data.records.find(r => r.kind === 'docaccess');
  assert.equal((await seller({ action: 'docaccess', id: revoked.id, version: revoked.version, decision: 'approve', hours: 24 })).status, 200);
  await db.prepare("UPDATE seller_records SET payload=json_set(payload,'$.expiresAt','2020-01-01T00:00:00.000Z') WHERE kind='docaccess'").run();
  assert.equal((await call('properties/public-one/documents', { token: account.token })).data.status, 'Expired');
  assert.equal((await call('documents/doc-1/file', { token: account.token })).status, 403);
  assert.equal((await call('properties/public-one/document-requests', { method: 'POST', token: account.token, body: {} })).status, 201, 'an expired buyer can ask again');
  assert.equal((await call('properties/public-one/documents', { token: account.token })).data.status, 'Pending');
  // Deleting a buyer account removes their name from the requests and the view log.
  const third = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Buyer Three', email: 'three@example.test' } })).data;
  await call('properties/public-one/document-requests', { method: 'POST', token: third.token, body: {} });
  assert.ok((await seller()).data.records.some(r => r.kind === 'docaccess' && r.buyerName === 'Buyer Three'));
  assert.equal((await call('auth/delete', { method: 'POST', token: third.token, body: { password: credentials.password } })).status, 200);
  const after = (await seller()).data.records.filter(r => r.kind === 'docaccess');
  assert.ok(!after.some(r => r.buyerName === 'Buyer Three' || r.buyerEmail === 'three@example.test'), 'the deleted buyer is no longer named');
});
test('origin checks and preflight allow the local Expo app and reject other websites', async () => {
  const allowed = await call('state', { token: account.token, headers: { Origin: 'http://localhost:8083' } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:8083');
  assert.equal((await call('listings', { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call('state', { method: 'OPTIONS', headers: { Origin: 'http://localhost:8083' } })).status, 204);
});
test('oversized and malformed payloads are rejected', async () => {
  assert.equal((await call('state', { method: 'PUT', token: account.token, body: { padding: 'x'.repeat(66000) } })).status, 413);
  const response = await mf.dispatchFetch('http://localhost:5173/api/buyer/state', { method: 'PUT', headers: { Authorization: `Bearer ${account.token}`, 'Content-Type': 'application/json' }, body: '{invalid' });
  assert.equal(response.status, 400);
});
test('database state survives a server restart', async () => {
  await mf.dispose(); mf = startHarness(); db = mf.db;
  assert.deepEqual((await call('state', { token: account.token })).data.saved, ['public-one']);
  assert.equal((await call('enquiries', { token: account.token })).data.enquiries.length, 1);
});
test('moved Seller handlers retain auth, publication and Buyer delivery', async () => {
  const request = async (body, seller = 'test-seller') => {
    const result = await mf.dispatchFetch('http://localhost:5173/api/workspace', { method: body ? 'POST' : 'GET', headers: { ...(seller ? { 'x-test-seller': seller } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: result.status, data: await result.json() };
  };
  assert.equal((await request(null, '')).status, 401);
  assert.equal((await mf.dispatchFetch('http://localhost:5173/api/research')).status, 401);
  const workspace = await request();
  assert.equal(workspace.status, 200);
  assert.equal(workspace.data.user.role, 'owner');
  assert.equal(workspace.data.members[0].userId, 'test-seller');
  const property = { title: 'Moved backend property', type: 'Plot', purpose: 'Sale', price: 1000000, area: 200, unit: 'sq yd', city: 'Guntur', village: 'Test village', phone: '9876543210', status: 'Available', assignedTo: 'test-seller' };
  const made = await request({ action: 'save', kind: 'property', data: property });
  assert.equal(made.status, 200);
  assert.equal((await request({ action: 'publish', id: made.data.id, version: 1, published: true, authorized: true })).status, 200);
  assert.ok((await call('listings')).data.listings.some(p => p.id === made.data.id));
  const sent = await call('enquiries', { method: 'POST', token: account.token, body: { propertyId: made.data.id, requestId: 'moved-backend-request', message: 'Does the moved backend work?' } });
  assert.equal(sent.status, 201);
  const records = (await request()).data.records;
  assert.ok(records.some(record => record.id === sent.data.id && record.kind === 'enquiry'));
  assert.equal((await request({ action: 'publish', id: made.data.id, version: 2, published: false }, 'another-seller')).status, 404);
});
test('property videos upload to server storage, save with a listing and stream to buyers with range support', async () => {
  const mp4 = new Uint8Array(4000); mp4.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]); for (let n = 12; n < mp4.length; n++) mp4[n] = n % 251;
  const upload = (bytes, type = 'video/mp4', seller = 'test-seller') => mf.dispatchFetch('http://localhost:5173/api/workspace', { method: 'POST', headers: { 'x-test-seller': seller, 'Content-Type': type }, body: bytes });
  await mf.dispatchFetch('http://localhost:5173/api/workspace', { headers: { 'x-test-seller': 'video-seller' } });
  assert.equal((await upload(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]), 'video/mp4', 'video-seller')).status, 400); // not a real video
  assert.equal((await upload(new Uint8Array(0), 'video/mp4', 'video-seller')).status, 400);
  const sent = await upload(mp4, 'video/mp4', 'video-seller');
  assert.equal(sent.status, 200);
  const { video } = await sent.json();
  assert.match(video, /^agentmart-video:[a-f0-9]{32}\.mp4$/);
  const save = (body) => mf.dispatchFetch('http://localhost:5173/api/workspace', { method: 'POST', headers: { 'x-test-seller': 'video-seller', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, data: await r.json() }));
  const property = { title: 'Video property', type: 'Plot', purpose: 'Sale', price: 1000000, area: 200, unit: 'sq yd', city: 'Guntur', village: 'Test village', phone: '9876543210', status: 'Available', video };
  assert.equal((await save({ action: 'save', kind: 'property', data: { ...property, video: 'https://evil.example/x.mp4' } })).status, 400);
  const made = await save({ action: 'save', kind: 'property', data: property });
  assert.equal(made.status, 200);
  assert.equal((await save({ action: 'publish', id: made.data.id, version: 1, published: true, authorized: true })).status, 200);
  const listed = (await call('listings')).data.listings.find(p => p.id === made.data.id);
  assert.match(listed.video, /\/api\/buyer\/video\?token=[a-f0-9]{32}\.mp4$/);
  const token = new URL(listed.video).searchParams.get('token');
  const whole = await mf.dispatchFetch('http://localhost:5173/api/buyer/video?token=' + token);
  assert.equal(whole.status, 200); assert.equal(whole.headers.get('content-type'), 'video/mp4'); assert.equal((await whole.arrayBuffer()).byteLength, 4000);
  const part = await mf.dispatchFetch('http://localhost:5173/api/buyer/video?token=' + token, { headers: { Range: 'bytes=100-199' } });
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 100-199/4000'); assert.equal((await part.arrayBuffer()).byteLength, 100);
  assert.equal((await mf.dispatchFetch('http://localhost:5173/api/buyer/video?token=' + '0'.repeat(32) + '.mp4')).status, 404);
});
test('listing photos are checked by AI when picked, saved and published', async () => {
  const photo = text => 'data:image/jpeg;base64,' + Buffer.from(text).toString('base64');
  const verdicts = (...list) => JSON.stringify({ photos: list.map(reason => reason ? { ok: false, reason } : { ok: true }) });
  const seller = async (body, keys = { gemini: 'g-key' }) => { const r = await mf.dispatchFetch('http://localhost:5173/api/workspace', { method: body ? 'POST' : 'GET', headers: { 'x-test-seller': 'photo-seller', 'x-test-ai': JSON.stringify(keys), 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, data: await r.json() }; };
  const property = { title: 'Photo property', type: 'Plot', purpose: 'Sale', price: 1000000, area: 200, unit: 'sq yd', city: 'Guntur', village: 'Test village', phone: '9876543210', status: 'Available' };
  const save = (photos, extra = {}, keys) => seller({ action: 'save', kind: 'property', ...extra, data: { ...property, photos, photosChecked: ['forged'] } }, keys);
  const publish = (id, version, keys) => seller({ action: 'publish', id, version, published: true, authorized: true }, keys);
  ai.calls.length = 0; ai.down = []; ai.busy = 0;
  // Picked: each photo gets its own verdict from one request.
  ai.answer = '```json\n' + verdicts('', 'sexual') + '\n```';
  const picked = await seller({ action: 'photoCheck', photos: [photo('house'), photo('bad')] });
  assert.deepEqual(picked.data.results, [{ ok: true, checked: true }, { ok: false, reason: 'sexual', checked: true }]);
  assert.equal(ai.calls.length, 1); assert.equal(ai.calls[0].body.messages[0].content.filter(x => x.type === 'image_url').length, 2);
  assert.equal((await seller({ action: 'photoCheck', photos: ['https://evil.example/x.jpg'] })).status, 400);
  // Saved: an app that skips the first step is still stopped, and a photo already checked is not sent again.
  const refused = await save([photo('house'), photo('bad')]);
  assert.equal(refused.status, 422); assert.match(refused.data.error, /^Photo 2 appears to show nudity/);
  const good = await save([photo('house')]);
  assert.equal(good.status, 200); assert.equal(ai.calls.length, 1);
  assert.equal((await publish(good.data.id, 1)).status, 200); assert.equal(ai.calls.length, 1);
  assert.equal((await call('listings')).data.listings.find(p => p.id === good.data.id).photosChecked, undefined);
  assert.ok((await seller()).data.records.some(x => x.kind === 'audit' && x.action === 'photo.rejected'));
  // AI down: the private draft is saved, but it cannot be published until its photos are checked.
  ai.down = ['generativelanguage.googleapis.com'];
  assert.deepEqual((await seller({ action: 'photoCheck', photos: [photo('later')] })).data.results, [{ ok: true, checked: false }]);
  const draft = await save([photo('later')]);
  assert.equal(draft.status, 200); assert.equal((await publish(draft.data.id, 1)).status, 503);
  ai.down = []; ai.answer = 'I cannot say'; assert.equal((await publish(draft.data.id, 1)).status, 503);
  ai.answer = verdicts('violence'); const blocked = await publish(draft.data.id, 1);
  assert.equal(blocked.status, 422); assert.match(blocked.data.error, /violence/);
  // A photo already on Cloudinary, sent straight to the server, is fetched and checked too.
  ai.calls.length = 0; ai.answer = verdicts('abuse');
  assert.equal((await save(['https://res.cloudinary.com/demo/image/upload/v1/x.jpg'])).status, 422);
  assert.match(ai.calls[0].body.messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,/);
  // The AI service's own filter refusing a photo counts as inappropriate.
  ai.finish = 'content_filter'; ai.answer = null;
  assert.deepEqual((await seller({ action: 'photoCheck', photos: [photo('filtered')] })).data.results, [{ ok: false, reason: 'other', checked: true }]);
  ai.finish = '';
  // OpenAI is asked only when the other services fail, one photo per request.
  const both = { gemini: 'g-key', openai: 'o-key' }, check = (texts, keys = both) => seller({ action: 'photoCheck', photos: texts.map(photo) }, keys).then(r => r.data.results);
  ai.answer = verdicts(''); await check(['backup 0']); assert.equal(moderation.calls.length, 0);
  ai.down = ['generativelanguage.googleapis.com'];
  assert.deepEqual(await check(['backup 1', 'backup 2']), [{ ok: true, checked: true }, { ok: true, checked: true }]);
  assert.deepEqual(moderation.calls.map(c => [c.path, c.key, c.body.model, c.body.input.length]), Array(2).fill(['/v1/moderations', 'Bearer o-key', 'omni-moderation-latest', 1]));
  moderation.flag = 'sexual'; assert.deepEqual(await check(['backup 3']), [{ ok: false, reason: 'sexual', checked: true }]);
  moderation.flag = 'violence/graphic'; assert.deepEqual(await check(['backup 4'], { openai: 'o-key' }), [{ ok: false, reason: 'violence', checked: true }]);
  moderation.flag = ''; const backed = await save([photo('backup 5')], {}, both);
  assert.equal((await publish(backed.data.id, 1, both)).status, 200);
  moderation.down = true; assert.deepEqual(await check(['backup 6']), [{ ok: true, checked: false }]);
  ai.down = []; moderation.down = false;
  // Videos: the browser's frames are checked before upload, and the server checks Cloudinary's own frames before publishing.
  const clip = 'https://res.cloudinary.com/demo/video/upload/v1/agentmart/clip.mp4';
  ai.calls.length = 0; ai.answer = verdicts('', 'sexual', 'sexual');
  const frames = await seller({ action: 'photoCheck', video: true, photos: ['frame 1', 'frame 2', 'frame 3'].map(photo) });
  assert.equal(frames.data.results[1].reason, 'sexual');
  assert.equal((await seller()).data.records.filter(x => x.kind === 'audit' && x.action === 'video.rejected').length, 1);
  const filmed = await seller({ action: 'save', kind: 'property', data: { ...property, photos: [photo('house')], video: clip, videoChecked: 'forged' } });
  assert.equal(filmed.status, 200);
  ai.down = ['generativelanguage.googleapis.com']; assert.equal((await publish(filmed.data.id, 1)).status, 503);
  ai.down = []; ai.calls.length = 0; ai.answer = verdicts('', '', '', '', '', 'violence');
  const refusedVideo = await publish(filmed.data.id, 1);
  assert.equal(refusedVideo.status, 422); assert.match(refusedVideo.data.error, /^The video appears to show violence/);
  assert.equal(ai.calls[0].body.messages[0].content.filter(x => x.type === 'image_url').length, 6);
  const other = await seller({ action: 'save', kind: 'property', id: filmed.data.id, version: 1, data: { ...property, photos: [photo('house')], video: clip.replace('clip', 'tour') } });
  ai.answer = verdicts('', '', '', '', '', ''); assert.equal((await publish(other.data.id, 2)).status, 200);
  const shown = (await call('listings')).data.listings.find(p => p.id === other.data.id); assert.ok(shown.video); assert.equal(shown.videoChecked, undefined);
  // No AI key: the check is off and nothing is sent.
  ai.calls.length = 0;
  const off = await save([photo('no key')], {}, {});
  assert.equal(off.status, 200); assert.equal((await publish(off.data.id, 1, {})).status, 200); assert.equal(ai.calls.length, 0);
});
test('expired sessions and logged-out tokens cannot be reused', async () => {
  await db.prepare('UPDATE buyer_sessions SET expires=0 WHERE user_id=?').bind(second.user.id).run();
  assert.equal((await call('state', { token: second.token })).status, 401);
  assert.equal((await call('auth/logout', { method: 'POST', token: account.token })).status, 200);
  assert.equal((await call('state', { token: account.token })).status, 401);
});
test('repeated login attempts are rate limited', async () => {
  let result;
  for (let i = 0; i < 11; i++) result = await call('auth/login', { method: 'POST', body: { email: 'rate@example.test', password: credentials.password } });
  assert.equal(result.status, 429); assert.equal(result.headers.get('retry-after'), '900');
});

test('a signed-in AgentMart buyer account gets a buyer session and can send enquiries', async () => {
  const linked = await call('auth/account', { method: 'POST', body: { accessToken: 'buyer-token-1' } });
  assert.equal(linked.status, 200);
  assert.ok(linked.data.token); assert.equal(linked.data.user.id, 'acct-buyer-1'); assert.equal(linked.data.user.email, 'account.buyer@example.test');
  assert.equal((await call('auth/me', { token: linked.data.token })).status, 200);
  const sent = await call('enquiries', { method: 'POST', token: linked.data.token, body: { propertyId: 'public-one', message: 'Hi, may I know more about this?', requestId: 'account-request-1' } });
  assert.equal(sent.status, 201);
  const row = await db.prepare('SELECT * FROM seller_records WHERE id=?').bind(sent.data.id).first();
  const enquiry = JSON.parse(row.payload);
  assert.equal(row.workspace_id, 'seller-one'); assert.equal(enquiry.name, 'Account Buyer'); assert.equal(enquiry.email, 'account.buyer@example.test'); assert.equal(enquiry.buyerMessage, 'Hi, may I know more about this?');
  const again = await call('auth/account', { method: 'POST', body: { accessToken: 'buyer-token-1' } });
  assert.equal(again.data.user.id, 'acct-buyer-1');
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM buyer_users WHERE id='acct-buyer-1'").first()).n, 1);
});
test('account linking rejects unknown tokens, seller accounts and missing tokens', async () => {
  assert.equal((await call('auth/account', { method: 'POST', body: { accessToken: 'not-a-real-token' } })).status, 401);
  assert.equal((await call('auth/account', { method: 'POST', body: { accessToken: 'seller-token' } })).status, 403);
  assert.equal((await call('auth/account', { method: 'POST', body: {} })).status, 401);
});
test('an account whose email matches an older buyer account never gets the older accounts data', async () => {
  const olderBefore = (await db.prepare('SELECT COUNT(*) AS n FROM buyer_enquiries WHERE buyer_id=?').bind(account.user.id).first()).n;
  const linked = await call('auth/account', { method: 'POST', body: { accessToken: 'buyer-token-clash' } });
  assert.equal(linked.status, 200);
  assert.equal(linked.data.user.id, 'acct-buyer-clash');
  assert.notEqual(linked.data.user.id, account.user.id);
  assert.equal((await call('enquiries', { token: linked.data.token })).data.enquiries.length, 0);
  assert.match(linked.data.user.email, /@accounts\.agentmart\.invalid$/);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM buyer_enquiries WHERE buyer_id=?").bind(account.user.id).first()).n, olderBefore);
  assert.equal((await db.prepare("SELECT id FROM buyer_users WHERE email='one@example.test'").first()).id, account.user.id);
});
test('deleting a buyer removes their data and strips their details from enquiries sellers keep', async () => {
  const leaving = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Leaving Buyer', email: 'leaving@example.test' } })).data;
  const staying = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Staying Buyer', email: 'staying@example.test' } })).data;
  const sent = (await call('enquiries', { method: 'POST', token: leaving.token, body: { propertyId: 'public-one', message: 'Is it still available?', requestId: 'leaving-one', phone: '9876543210' } })).data;
  assert.ok(sent.id);
  assert.equal((await call('auth/delete', { method: 'POST' })).status, 401);
  assert.equal((await call('auth/delete', { method: 'POST', token: leaving.token })).status, 200);
  for (const [table, column] of [['buyer_users', 'id'], ['buyer_sessions', 'user_id'], ['buyer_state', 'user_id'], ['buyer_enquiries', 'buyer_id']])
    assert.equal((await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column}=?`).bind(leaving.user.id).first()).n, 0, table);
  const kept = JSON.parse((await db.prepare('SELECT payload FROM seller_records WHERE id=?').bind(sent.id).first()).payload);
  assert.equal(kept.name, 'Deleted user'); assert.equal(kept.email, ''); assert.equal(kept.phone, ''); assert.equal(kept.buyerMessage, 'Is it still available?');
  assert.equal((await call('state', { token: leaving.token })).status, 401);
  assert.equal((await call('state', { token: staying.token })).status, 200);
});

test('site visits: a buyer requests, reschedules and cancels, with the rules enforced on the server', async () => {
  const hours = h => new Date(Date.now() + h * 3600000).toISOString();
  const second = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Visit Buyer', email: 'visit-one@example.test' } })).data;
  const account = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Other Buyer', email: 'visit-other@example.test' } })).data;
  const enquiry = (await call('enquiries', { method: 'POST', token: second.token, body: { propertyId: 'public-two', message: 'I would like to visit.', requestId: 'visit-request-1' } })).data.id;
  const bad = (await call('visits', { method: 'POST', token: second.token, body: { enquiryId: enquiry, scheduled: hours(1) } }));
  assert.equal(bad.status, 400);
  assert.equal((await call('visits', { method: 'POST', token: second.token, body: { enquiryId: enquiry, scheduled: 'tomorrow' } })).status, 400);
  assert.equal((await call('visits', { method: 'POST', token: account.token, body: { enquiryId: enquiry, scheduled: hours(48) } })).status, 404);
  const created = await call('visits', { method: 'POST', token: second.token, body: { enquiryId: enquiry, scheduled: hours(48) } });
  assert.equal(created.status, 201);
  const visit = created.data.visit;
  assert.equal(visit.status, 'Proposed'); assert.equal(visit.proposedBy, 'buyer'); assert.equal(visit.canReschedule, true);
  const stored = await db.prepare('SELECT workspace_id,kind FROM seller_records WHERE id=?').bind(visit.id).first();
  assert.equal(stored.workspace_id, 'seller-one'); assert.equal(stored.kind, 'visit');
  assert.equal((await call('visits', { method: 'POST', token: second.token, body: { enquiryId: enquiry, scheduled: hours(72) } })).status, 409);
  assert.equal((await call('visits', { token: second.token })).data.visits.length, 1);
  assert.equal((await call('visits', { token: account.token })).data.visits.length, 0);
  assert.equal((await call(`visits/${visit.id}/confirm`, { method: 'POST', token: second.token, body: {} })).status, 409);
  assert.equal((await call(`visits/${visit.id}/cancel`, { method: 'POST', token: account.token, body: {} })).status, 404);
  const first = await call(`visits/${visit.id}/reschedule`, { method: 'POST', token: second.token, body: { scheduled: hours(50) } });
  assert.equal(first.status, 200); assert.equal(first.data.visit.rescheduleCount, 1);
  assert.equal((await call(`visits/${visit.id}/reschedule`, { method: 'POST', token: second.token, body: { scheduled: hours(52) } })).status, 200);
  assert.equal((await call(`visits/${visit.id}/reschedule`, { method: 'POST', token: second.token, body: { scheduled: hours(54) } })).status, 409);
  const cancelled = await call(`visits/${visit.id}/cancel`, { method: 'POST', token: second.token, body: { reason: 'Plans changed' } });
  assert.equal(cancelled.data.visit.status, 'Cancelled');
  assert.equal((await call(`visits/${visit.id}/cancel`, { method: 'POST', token: second.token, body: {} })).status, 409);
});

test('site visits: a buyer confirms a time the seller proposed, and cannot change a visit that starts soon', async () => {
  const hours = h => new Date(Date.now() + h * 3600000).toISOString();
  const second = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Visit Buyer Two', email: 'visit-two@example.test' } })).data;
  const enquiry = (await call('enquiries', { method: 'POST', token: second.token, body: { propertyId: 'public-one', message: 'Another visit please.', requestId: 'visit-request-2' } })).data.id;
  const insert = (id, scheduled) => db.prepare('INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,?,?,1,?,?)').bind(id, 'seller-one', 'visit', JSON.stringify({ enquiryId: enquiry, propertyId: 'public-one', scheduled, status: 'Proposed', buyerConfirmed: false }), '2026-11-24T00:00:00Z', '2026-11-24T00:00:00Z').run();
  await insert('seller-visit-far', hours(48)); await insert('seller-visit-soon', hours(1));
  const confirmed = await call('visits/seller-visit-far/confirm', { method: 'POST', token: second.token, body: {} });
  assert.equal(confirmed.status, 200); assert.equal(confirmed.data.visit.status, 'Confirmed'); assert.equal(confirmed.data.visit.buyerConfirmed, true);
  const soon = await call('visits/seller-visit-soon/cancel', { method: 'POST', token: second.token, body: {} });
  assert.equal(soon.status, 409);
});

test('seller ratings: a buyer rates after the visit time, once per seller, and the property shows the average', async () => {
  const token = await directBuyer('rating-buyer-identifier', 'rating@example.test', 0);
  const enquiry = 'rating-enquiry';
  await db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,'seller-one','enquiry','{}',1,'2026-12-01','2026-12-01')").bind(enquiry).run();
  await db.prepare('INSERT INTO buyer_enquiries(id,buyer_id,request_id,property_id,created) VALUES(?,?,?,?,?)').bind(enquiry, 'rating-buyer-identifier', 'rating-request', 'public-one', '2026-12-01').run();
  const visit = (id, hours) => db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,'seller-one','visit',?,1,'2026-12-01','2026-12-01')").bind(id, JSON.stringify({ enquiryId: enquiry, propertyId: 'public-one', status: 'Proposed', scheduled: new Date(Date.now() + hours * 3600000).toISOString() })).run();
  await visit('rating-later', 48); await visit('rating-past', -3);
  const rate = (id, stars) => call(`visits/${id}/rate`, { method: 'POST', token, body: { stars } });
  assert.equal((await rate('rating-later', 5)).status, 409, 'not before the visit');
  assert.equal((await rate('rating-past', 6)).status, 400);
  assert.equal((await rate('rating-past', 2)).status, 200);
  assert.equal((await rate('rating-past', 4)).status, 200, 'a rating can be changed');
  assert.deepEqual((await call('seller-rating?propertyId=public-one', { token })).data, { count: 1, average: 4 });
  assert.equal((await call('visits', { token })).data.visits.find(v => v.id === 'rating-past').myRating, 4);
});

test('read receipts: the buyer opening a chat records when seller messages were read, and only for their own chats', async () => {
  const reader = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Receipt Buyer', email: 'receipt-one@example.test' } })).data;
  const stranger = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Receipt Stranger', email: 'receipt-two@example.test' } })).data;
  const id = (await call('enquiries', { method: 'POST', token: reader.token, body: { propertyId: 'public-one', message: 'Is this available?', requestId: 'receipt-request-1' } })).data.id;
  const stored = async () => JSON.parse((await db.prepare('SELECT payload FROM seller_records WHERE id=?').bind(id).first()).payload);
  // Nothing from the seller yet, so there is nothing to mark as read.
  assert.equal((await call(`enquiries/${id}/seen`, { method: 'POST', token: reader.token, body: {} })).status, 200);
  assert.equal((await stored()).buyerSeenAt, undefined);
  const payload = await stored();
  payload.messages.push({ body: 'Yes, it is.', sender: 'agent-one', at: new Date().toISOString() });
  await db.prepare('UPDATE seller_records SET payload=?,version=version+1 WHERE id=?').bind(JSON.stringify(payload), id).run();
  assert.equal((await call('enquiries', { token: reader.token })).data.enquiries[0].buyerSeenAt, '');
  assert.equal((await call(`enquiries/${id}/seen`, { method: 'POST', token: stranger.token, body: {} })).status, 404);
  assert.equal((await stored()).buyerSeenAt, undefined);
  assert.equal((await call(`enquiries/${id}/seen`, { method: 'POST', token: reader.token, body: {} })).status, 200);
  const seenAt = (await stored()).buyerSeenAt;
  assert.ok(Number.isFinite(Date.parse(seenAt)));
  assert.equal((await call('enquiries', { token: reader.token })).data.enquiries[0].buyerSeenAt, seenAt);
  // Opening the chat again with nothing new changes nothing.
  const version = (await db.prepare('SELECT version FROM seller_records WHERE id=?').bind(id).first()).version;
  assert.equal((await call(`enquiries/${id}/seen`, { method: 'POST', token: reader.token, body: {} })).status, 200);
  assert.equal((await db.prepare('SELECT version FROM seller_records WHERE id=?').bind(id).first()).version, version);
});


test('new published listings notify only matching history/preferences, once, with private authenticated inboxes', async () => {
  const register = async name => (await call('auth/register', { method: 'POST', body: { ...credentials, name, email: name + '@alerts.test' } })).data;
  const viewer = await register('viewer'), preferred = await register('preferred'), unrelated = await register('unrelated'), disabled = await register('disabled');
  const seed = async (id, values = {}) => {
    const p = { title: 'Vijayawada plot', type: 'Plot', city: 'Vijayawada', purpose: 'Sale', status: 'Available', published: false, price: 1000000, area: 200, unit: 'sq yd', ...values };
    await db.prepare('INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,?,?,1,?,?)')
      .bind(id, 'seller-one', 'property', JSON.stringify(p), '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z').run();
  };
  const seller = async id => {
    const row = await db.prepare('SELECT version FROM seller_records WHERE id=?').bind(id).first();
    const response = await mf.dispatchFetch('http://localhost:5173/api/workspace', {
      method: 'POST', headers: { 'x-test-seller': 'owner-one', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'publish', id, version: row.version, published: true, authorized: true }),
    });
    assert.equal(response.status, 200, await response.text());
  };
  await seed('alert-viewed', { published: true });
  await seed('alert-new');
  await seed('alert-wrong-city', { city: 'Hyderabad' });
  await seed('alert-wrong-type', { type: 'House' });
  await seed('alert-rental', { purpose: 'Rent' });
  assert.equal((await call('property-interest', { method: 'POST', body: { propertyId: 'alert-viewed' } })).status, 401);
  assert.equal((await call('property-interest', { method: 'POST', token: viewer.token, body: { propertyId: 'alert-new' } })).status, 404, 'drafts cannot create interests');
  for (const user of [viewer, disabled]) assert.equal((await call('property-interest', { method: 'POST', token: user.token, body: { propertyId: 'alert-viewed' } })).status, 200);
  // Seller cards: each buyer's first open counts once, a refresh within 30 minutes does not, and the seller's workspace shows the totals.
  const workspaceRecord = async id => (await (await mf.dispatchFetch('http://localhost:5173/api/workspace', { headers: { 'x-test-seller': 'owner-one' } })).json()).records.find(r => r.id === id);
  const first = await workspaceRecord('alert-viewed');
  assert.equal(first.views, 2); assert.equal(first.viewers, 2); assert.ok(first.lastViewedAt);
  assert.equal((await call('property-interest', { method: 'POST', token: viewer.token, body: { propertyId: 'alert-viewed' } })).status, 200);
  assert.equal((await workspaceRecord('alert-viewed')).views, 2, 'a repeat open within 30 minutes is not a new view');
  await db.prepare("UPDATE property_views SET last_at='2020-01-01T00:00:00.000Z'").run();
  assert.equal((await call('property-interest', { method: 'POST', token: viewer.token, body: { propertyId: 'alert-viewed' } })).status, 200);
  const later = await workspaceRecord('alert-viewed'); assert.equal(later.views, 3); assert.equal(later.viewers, 2);
  assert.equal((await workspaceRecord('alert-wrong-city')).views, 0);
  // Promotional notifications (every new listing) have their own test below; here they are off so only matching is checked.
  for (const user of [viewer, unrelated]) assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: user.token, body: { enabled: true, promotions: false } })).status, 200);
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: preferred.token, body: { city: 'vijayawada', type: 'plot', maxPrice: 2000000, enabled: true, promotions: false } })).status, 200);
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: disabled.token, body: { enabled: false, promotions: false } })).status, 200);
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: viewer.token, body: { enabled: true, maxPrice: -1 } })).status, 400);
  // Make the event ordering deterministic without sleeping.
  await db.prepare("UPDATE buyer_interests SET started='2026-01-01T00:00:00Z'").run();
  await db.prepare("UPDATE buyer_alert_preferences SET started='2026-01-01T00:00:00Z'").run();
  assert.equal((await call('push-device', { method: 'POST', token: viewer.token, body: { token: 'invalid' } })).status, 400);
  assert.equal((await call('push-device', { method: 'POST', token: viewer.token, body: { token: 'ExpoPushToken[test-device]' } })).status, 200);
  await seller('alert-new');
  const inbox = async user => (await call('listing-alerts', { token: user.token })).data.alerts;
  assert.deepEqual((await inbox(viewer)).map(n => n.propertyId), ['alert-new']);
  assert.deepEqual((await inbox(preferred)).map(n => n.propertyId), ['alert-new']);
  assert.deepEqual(await inbox(unrelated), []);
  assert.deepEqual(await inbox(disabled), []);
  await seller('alert-new');
  assert.equal((await inbox(viewer)).length, 1, 'repeat publication never duplicates the alert');
  for (const id of ['alert-wrong-city', 'alert-wrong-type', 'alert-rental']) await seller(id);
  assert.equal((await inbox(viewer)).length, 1, 'history must match city, type and sale/rental purpose');
  assert.equal((await call('listing-alerts')).status, 401);
  const joined = (await call('listing-alerts', { token: viewer.token })).data.joined;
  assert.equal(joined, (await db.prepare('SELECT created FROM buyer_users WHERE id=?').bind(viewer.user.id).first()).created, 'the welcome notification is dated when the buyer joined');
  const job = await db.prepare("SELECT * FROM buyer_push_jobs WHERE token='ExpoPushToken[test-device]'").first();
  assert.ok(job && !job.done, 'phone delivery is durably queued');
  const drain = async () => mf.dispatchFetch('http://localhost:5173/_test/push');
  pushStub.fail = true;
  await drain();
  assert.equal((await db.prepare('SELECT done FROM buyer_push_jobs WHERE id=?').bind(job.id).first()).done, 0, 'temporary failures remain queued');
  await db.prepare('UPDATE buyer_push_jobs SET next_at=0 WHERE id=?').bind(job.id).run();
  pushStub.fail = false;
  await drain();
  assert.ok(pushStub.messages.some(m => m.to === 'ExpoPushToken[test-device]' && m.data.propertyId === 'alert-new'), 'push includes a property deep link');
  assert.equal((await db.prepare('SELECT ticket FROM buyer_push_jobs WHERE id=?').bind(job.id).first()).ticket, 'test-ticket');
  await db.prepare('UPDATE buyer_push_jobs SET next_at=0 WHERE id=?').bind(job.id).run();
  await drain();
  assert.equal((await db.prepare('SELECT done FROM buyer_push_jobs WHERE id=?').bind(job.id).first()).done, 1, 'delivery receipts are checked');
  assert.equal((await call('push-device', { method: 'POST', token: viewer.token, body: { token: 'ExpoPushToken[test-device]', remove: true } })).status, 200);
  await seed('alert-after-logout');
  assert.equal((await call('push-device', { method: 'POST', token: viewer.token, body: { token: 'ExpoPushToken[logout-device]' } })).status, 200);
  await seller('alert-after-logout');
  await call('auth/logout', { method: 'POST', token: viewer.token });
  const sentBefore = pushStub.messages.length;
  await drain();
  assert.equal(pushStub.messages.length, sentBefore, 'revoked sessions never receive pushes');
  // Withdrawal removes an existing recommendation from the inbox.
  const p = JSON.parse((await db.prepare('SELECT payload FROM seller_records WHERE id=?').bind('alert-new').first()).payload);
  await db.prepare('UPDATE seller_records SET payload=? WHERE id=?').bind(JSON.stringify({ ...p, published: false }), 'alert-new').run();
  assert.ok(!(await inbox(preferred)).some(n => n.propertyId === 'alert-new'));
});

test('government records: RERA, land rates, the listed plot and auctions come from India Property Register, cached, without exposing the key', async () => {
  const listing = { title: 'Register plot', type: 'Plot', purpose: 'Sale', price: 3000000, area: 200, unit: 'sq yd', city: 'Amaravati', village: 'Rayapudi', mandal: 'Thullur', district: 'Guntur', survey: '123/2A', published: true, status: 'Available', insights: { rera: 'P02200012345' } };
  const put = (id, payload) => db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,'seller-one','property',?,1,?,?)").bind(id, JSON.stringify(payload), '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z').run();
  await put('register-one', listing);
  await put('register-unknown', { ...listing, insights: { rera: 'P99999999999' }, village: 'Nowhere', survey: '' });
  register.calls.length = 0;
  assert.deepEqual((await call('register/status')).data, { enabled: true });
  assert.deepEqual((await call('register/status', { headers: { 'x-test-register-off': '1' } })).data, { enabled: false });
  assert.equal((await call('register/rera?id=register-one', { headers: { 'x-test-register-off': '1' } })).status, 503, 'no key, no lookups');

  const rera = await call('register/rera?id=register-one');
  assert.equal(rera.status, 200);
  assert.deepEqual({ name: rera.data.project.name, promoter: rera.data.project.promoter, status: rera.data.project.status }, { name: 'Test Towers', promoter: 'Test Builders', status: 'Ongoing' });
  assert.equal(rera.data.project.url, 'https://indiapropertyregister.com/rera/andhra-pradesh/P02200012345');
  assert.equal((await call('register/rera?id=register-one')).data.project.name, 'Test Towers');
  assert.equal(register.calls.filter(c => c.startsWith('/rera')).length, 1, 'the second look is served from the saved copy');
  assert.equal((await call('register/rera?id=register-unknown')).data.project, null, 'a number missing from the RERA register says so');

  const rates = await call('register/rates?id=register-one');
  assert.deepEqual({ level: rates.data.level, place: rates.data.place, rate: rates.data.rates[0].rate, per: rates.data.rates[0].per }, { level: 'village', place: 'Rayapudi', rate: 12000, per: 'sq yd' });
  assert.ok(register.calls.includes('/village/589123/rates'), 'the village in the listed mandal is chosen');

  assert.equal((await call('register/land?id=register-one')).status, 401, 'owner names need a signed-in buyer');
  const buyer = (await call('auth/register', { method: 'POST', body: { name: 'Records Buyer', email: 'records@example.test', password: 'a-long-test-password-456' } })).data.token;
  await grantCoins('records@example.test', 1000);
  const land = await call('register/land?id=register-one', { token: buyer });
  assert.equal(land.status, 200);
  assert.deepEqual(land.data.record.holders, [{ name: 'Test Holder', relation: 'S/o Test Parent', share: '1/1', area: '0.5 acre' }]);
  assert.deepEqual(land.data.record.mutations, [{ title: 'Sale', date: '2020-01-02' }]);
  assert.equal(land.data.record.asOf, '2026-11-01');
  assert.ok(!JSON.stringify(land.data).includes('98XXXX'), 'contact details are never passed on');
  assert.equal((await call('register/land?id=register-unknown', { token: buyer })).status, 404, 'no survey number, no lookup');

  // Verify seller: only a verdict, never the owners' names, for signed-in buyers, at most 10 names a day.
  const verify = name => call(`register/verify-seller?id=register-one&name=${encodeURIComponent(name)}`, { token: buyer });
  assert.equal((await call('register/verify-seller?id=register-one&name=Test%20Holder')).status, 401, 'needs a signed-in buyer');
  const yes = await verify('Sri T. Test Holdr');
  assert.deepEqual({ result: yes.data.result, owners: yes.data.owners, survey: yes.data.survey }, { result: 'match', owners: 1, survey: '123/2A' });
  assert.ok(!JSON.stringify(yes.data).includes('Holder'), 'owner names never leave the server');
  assert.equal((await verify('Ramesh Holder')).data.result, 'partial');
  assert.equal((await verify('Ramesh Kumar')).data.result, 'nomatch');
  assert.equal((await verify('12')).status, 400, 'a name in English letters');
  assert.equal((await call('register/verify-seller?id=register-unknown&name=Test%20Holder', { token: buyer })).status, 404);
  for (let i = 0; i < 7; i++) assert.equal((await verify('Test Holder')).status, 200); // 3 names above + 7 = 10
  assert.equal((await verify('Test Holder')).status, 429, 'at most 10 names a day');

  // The full government report: every record for the plot, village and district in one answer, without people's names.
  assert.equal((await call('register/report?id=register-one')).status, 401, 'the report needs a signed-in buyer');
  const govReport = await call('register/report?id=register-one', { token: buyer });
  assert.equal(govReport.status, 200);
  assert.equal(govReport.data.matched, true); assert.match(govReport.data.place, /^Rayapudi, Thullur, Guntur, Andhra Pradesh$/);
  const parts = Object.fromEntries(govReport.data.parts.map(x => [x.id, x]));
  assert.deepEqual(Object.keys(parts), ['land', 'rera', 'layers', 'acquisitions', 'rates', 'cases', 'mutations', 'village', 'houses', 'rera-projects', 'auctions', 'plans', 'sources'], 'plot first, then village, then district, then state');
  assert.ok(register.calls.some(c => c.startsWith('/rera/projects?') && c.includes('village=589123')), 'RERA projects of the village, not the whole district');
  assert.equal(parts['rera-projects'].data.projects[0].name, 'Test Towers');
  assert.equal(parts.layers.error, undefined, 'a village call sends no state, which the API refuses');
  assert.equal(parts.land.data.plotNo, '123/2A'); assert.equal(parts.rates.data.rates[0].rate_inr, 12000);
  assert.ok(parts.village.data.boundary, 'the village outline for the map'); assert.equal(parts.auctions.data.auctions[0].title, 'House at Brodipet');
  assert.equal(parts.cases.error, 'No record found.', 'a missing part is reported, not fatal');
  const reportText = JSON.stringify(govReport.data);
  for (const secret of ['Test Holder', 'Test Parent', 'PRIVATE PERSON', '9876543210', '98XXXX']) assert.ok(!reportText.includes(secret), `no ${secret} in the report`);
  for (let i = 0; i < 4; i++) assert.equal((await call('register/report?id=register-one', { token: buyer })).status, 200);
  assert.equal((await call('register/report?id=register-one', { token: buyer })).status, 429, 'at most 5 reports a day');

  const auctions = await call('register/auctions?city=Guntur');
  assert.deepEqual({ area: auctions.data.area, title: auctions.data.auctions[0].title, reserve: auctions.data.auctions[0].reserve, date: auctions.data.auctions[0].date }, { area: 'Guntur, Andhra Pradesh', title: 'House at Brodipet', reserve: 2500000, date: '2026-12-30' });
  assert.ok(register.calls.some(c => c.startsWith('/auctions?district=505')));
  assert.equal((await call('register/auctions?city=Tenali')).data.area, 'Guntur, Andhra Pradesh', 'a town shows the auctions of its district');
  const wide = await call('register/rates?id=register-unknown'); assert.deepEqual([wide.data.level, wide.data.place, wide.data.rates[0].median], ['district', 'Guntur', 5000000]);
  assert.equal(register.calls.filter(c => c === '/state/28/districts').length, 1, 'the district list is fetched once');

  // Legal check of any plot: signed-in people only, with restricted lists matched by survey number and no personal names.
  const legal = (query, options = { token: buyer }) => call('register/legal?' + new URLSearchParams({ state: 'Andhra Pradesh', village: 'Rayapudi', ...query }), options);
  assert.equal((await legal({}, {})).status, 401);
  assert.deepEqual((await legal({})).data.choices.map(c => c.lgd), [111, 589123], 'two villages of that name: the person chooses');
  register.case = true;
  const report = (await legal({ lgd: '589123', survey: '123/2A', rera: 'P02200012345' })).data.report;
  assert.deepEqual(report.restricted, [{ kind: 'prohibited_22a', reference: 'RC 1', authority: 'ENDOWMENTS', surveys: '99, 123', date: '30-10-2025' }]);
  assert.deepEqual([report.villageRestricted, report.villageAcquisitions, report.acquisitions.length, report.plotFound, report.rera.found], [2, 1, 0, true, true]);
  assert.deepEqual(report.courtCases, [{ court: 'Civil Court, Guntur', status: 'PENDING', date: '2027-01-04' }]);
  assert.equal(report.deeds[0].title, 'Sale deed');
  const kept = JSON.stringify((await db.prepare("SELECT payload FROM seller_records WHERE kind='register'").all()).results.filter(x => x.payload.includes('legal-')));
  assert.doesNotMatch(JSON.stringify(report) + kept, /PRIVATE PERSON|Test Holder|98XXXX/);
  const spent = register.calls.length;
  assert.equal((await legal({ lgd: '589123', survey: '46' }, { headers: { 'x-test-seller': 'owner-one' } })).data.report.acquisitions.length, 1, 'a signed-in seller can check too');
  assert.equal(register.calls.length, spent + 1, 'only the new plot lookup is paid for');
  assert.deepEqual((await legal({ village: 'Twinpur' })).data.choices.map(c => c.lgd), [71, 72], 'only villages of the chosen state');
  for (const bad of [{ state: 'Atlantis' }, { village: 'x' }, { survey: '1;2' }, { lgd: 'abc' }]) assert.equal((await legal(bad)).status, 400);
  // Other states: the listing's own state is used, and an unknown one shows nothing rather than another state's records.
  const lookup = (kind, number, options = { token: buyer }) => call('register/lookup?' + new URLSearchParams({ kind, number, state: 'Andhra Pradesh' }), options);
  assert.equal((await lookup('agent', 'A0NEW1', {})).status, 401);
  const agent = (await lookup('agent', 'A0NEW1')).data, old = (await lookup('agent', 'A0OLD1')).data, building = (await lookup('building', 'B.P. No. 1/2016')).data, tax = (await lookup('tax', '1046000001')).data, society = (await lookup('society', 'Testpur')).data;
  assert.deepEqual([agent.entries[0].name, agent.entries[0].expired, old.entries[0].expired], ['Test Realty', undefined, true]);
  assert.deepEqual([building.entries[0].place, tax.entries[0].tax, tax.entries[0].dues, society.place, society.entries[0].flats], ['Plot 19', 13880, undefined, 'Greater Testpur', 53], 'unpublished dues are not shown as zero');
  assert.deepEqual((await lookup('agent', 'X999')).data.entries, [], 'an unknown number is an answer, not an error');
  const paid = register.calls.length; await lookup('tax', '1046000001'); assert.equal(register.calls.length, paid, 'a repeat is free');
  for (const [kind, number] of [['owner', 'A1'], ['agent', 'nonumber'], ['tax', '1;2'], ['society', '99']]) assert.equal((await lookup(kind, number)).status, 400);
  const marked = (await call('register/restricted?id=register-one')).data;
  assert.deepEqual([marked.village, marked.entries.map(x => x.surveys), marked.listed], ['Rayapudi', ['99, 123'], 2], 'the listing is on the 22A list');
  await put('register-far', { ...listing, mandal: 'Otherplace', district: 'Kurnool', city: 'Kurnool' });
  assert.deepEqual((await call('register/restricted?id=register-far')).data.entries, [], 'a village of the same name elsewhere gives no warning');
  assert.equal((await call('register/restricted?id=register-unknown')).status, 404);
  assert.ok(!JSON.stringify([agent, building, tax, society, marked, (await db.prepare("SELECT payload FROM seller_records WHERE kind='register'").all()).results.filter(x => /lookup-|societies|legal-layers/.test(x.payload))]).includes('PRIVATE'), 'no names or addresses are returned or kept');
  await db.prepare("DELETE FROM seller_records WHERE id='register-far'").run();
  await put('register-ka', { ...listing, city: 'Mysuru', village: 'Nowhere', district: 'Mysuru', state: 'Karnataka', insights: { rera: 'PRM/KA/RERA/1251/446/PR/171015/000419' } });
  await put('register-odd', { ...listing, city: 'Oddtown', state: 'Atlantis' });
  const ka = await call('register/rera?id=register-ka'); assert.deepEqual([ka.data.state, ka.data.project.name], ['Karnataka', 'Mysuru Heights']);
  const before = register.calls.length; assert.equal((await call('register/rera?id=register-odd')).status, 404); assert.equal(register.calls.length, before);
  assert.deepEqual([(await call('register/auctions?city=Mysuru')).data.area, (await call('register/auctions?city=Karnataka')).data.area], ['Mysuru, Karnataka', 'Karnataka']);
  assert.ok(!register.calls.includes('/search?q=Mysuru&limit=50'), 'a city with listings needs no search');
  await db.prepare("DELETE FROM seller_records WHERE id IN ('register-ka','register-odd')").run();
  await db.prepare("DELETE FROM seller_records WHERE kind='register'").run();
  assert.equal((await call('register/auctions?city=Mysuru')).data.area, 'Mysuru, Karnataka', 'a place without listings is searched for');
  const lost = await call('register/auctions?city=Nosuchplace'); assert.deepEqual([lost.status, lost.data.auctions], [200, []]);
  assert.equal((await call('register/rates?id=private-one')).status, 404, 'unpublished listings are not looked up');
  assert.ok(!JSON.stringify([rera.data, rates.data, land.data, auctions.data]).includes('test-register-key'));
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM seller_records WHERE workspace_id='seller-one' AND kind='register'").first().then(r => r.n), 0, 'saved answers stay out of the seller workspace');
  await db.prepare("DELETE FROM seller_records WHERE id IN ('register-one','register-unknown')").run();
});

// Gives a test buyer coins directly in the test database (coinBuyer signs in as the shared test account only).
async function grantCoins(email, coins) {
  const id = (await db.prepare("SELECT id FROM buyer_users WHERE email=?").bind(email).first()).id;
  await db.prepare("INSERT OR REPLACE INTO buyer_coin_accounts(user_id,balance) VALUES(?,?)").bind(id, coins).run();
  return id;
}

test('government records tools: every tool runs for signed-in people, names places, keeps answers and never passes on people', async () => {
  const buyer = (await call('auth/register', { method: 'POST', body: { name: 'Tools Buyer', email: 'tools@example.test', password: 'a-long-test-password-789' } })).data.token;
  await grantCoins('tools@example.test', 1000);
  const tool = (id, query = {}, options = { token: buyer }) => call('register/tool?' + new URLSearchParams({ tool: id, state: 'Andhra Pradesh', ...query }), options);
  assert.equal((await tool('rera-projects', { district: 'Guntur' }, {})).status, 401, 'signed-in people only');

  const projects = await tool('rera-projects', { district: 'Guntur' });
  assert.equal(projects.status, 200);
  assert.equal(projects.data.data.projects[0].name, 'Test Towers');
  assert.ok(register.calls.includes('/rera/projects?state=28&district=505'), 'the district name becomes its code');
  assert.equal(projects.data.data.projects[0].promoter.name, 'Test Builders', 'the builder company stays');
  assert.doesNotMatch(JSON.stringify(projects.data), /PRIVATE|9876543210/, 'contact people and phone numbers are removed');
  const paid = register.calls.length;
  await tool('rera-projects', { district: 'Guntur' });
  assert.equal(register.calls.length, paid, 'a repeated question is free');

  const before = register.calls.length;
  const history = await tool('plot-lookup', { village: 'Rayapudi', plot: '123/2A' });
  assert.equal(history.status, 200);
  assert.deepEqual(register.calls.slice(before), ['/plot/lookup?state=28&village=Rayapudi&plot=123%2F2A'], 'one paid call finds the plot and its records');
  assert.doesNotMatch(JSON.stringify(history.data), /PRIVATE/, 'deed parties are removed');
  await tool('plot-lookup', { village: 'Rayapudi', plot: '123/2A' });
  assert.equal(register.calls.length, before + 1, 'the same history again is free');

  const village = await tool('village', { lgd: 'Rayapudi', geometry: '1' });
  assert.deepEqual(village.data.choices.options.map(o => o.value), ['111', '589123'], 'a name with two villages asks which one');
  const chosen = await tool('village', { lgd_code: '589123', geometry: '1' });
  assert.equal(chosen.data.data.boundary.geometry.type, 'Polygon', 'outlines come back for the map');

  const deed = (await tool('deed-lookup', { ref: 'SVN-1-01673-2016-17' })).data.data.deed;
  assert.deepEqual([deed.consideration_inr, deed.schedule.survey_no, deed.remarks, deed.parties, deed.executant], [500000, '123/2A', '[hidden]', undefined, undefined], 'parties and text naming them are removed');
  const kept = (await db.prepare("SELECT payload FROM seller_records WHERE kind='register'").all()).results.map(x => x.payload).join();
  assert.doesNotMatch(kept, /PRIVATE|9876543210/, 'nothing about people is kept either');

  assert.equal((await tool('account')).status, 403, 'the wallet is for Seller Studio owners and managers');
  await db.prepare("INSERT OR IGNORE INTO seller_members(workspace_id,user_id,email,name,role,active,joined) VALUES('seller-one','owner-one','owner@example.test','Owner One','owner',1,'2030-01-01T00:00:00Z')").run();
  const wallet = await tool('account', {}, { headers: { 'x-test-seller': 'owner-one' } });
  assert.deepEqual([wallet.status, wallet.data.data.balance_inr, JSON.stringify(wallet.data).includes('private@example.test')], [200, 100, false]);

  const refresh = await tool('refresh', { ipr_id: 'P0123456789ABCDEF' });
  assert.deepEqual([refresh.data.data.status, register.posts], ['queued', ['/refresh']], 'a fresh read is sent as POST');

  for (const bad of [{ tool: 'owners-search' }, { tool: 'pincode', pin: 'abc' }, { tool: 'plot', ipr_id: '123' }, { tool: 'rera-projects', state: 'Atlantis' }, { tool: 'search', q: '<script>' }, { tool: 'village', lgd_code: 'a;b' }])
    assert.equal((await tool(bad.tool, bad)).status, 400, JSON.stringify(bad));
  assert.ok(!JSON.stringify([projects.data, chosen.data, deed, wallet.data]).includes('test-register-key'));
  await db.prepare("DELETE FROM seller_records WHERE kind='register'").run();
});

test('bank loan: the seller-stated loan availability and lending banks reach buyers with the listing', async () => {
  const base = { title: 'Loan plot', type: 'Plot', purpose: 'Sale', price: 2500000, area: 180, unit: 'sq yd', city: 'Guntur', village: 'Loan village', published: true, status: 'Available' };
  const put = (id, payload) => db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,'seller-one','property',?,1,?,?)").bind(id, JSON.stringify(payload), '2026-11-21T00:00:00Z', '2026-11-21T00:00:00Z').run();
  const ids = ['loan-yes', 'loan-no', 'loan-unset', 'loan-blank'];
  await put('loan-yes', { ...base, insights: { bankLoan: 'Yes', loanBanks: 'Test Bank, Sample Bank' } });
  await put('loan-no', { ...base, insights: { bankLoan: 'No' } });
  await put('loan-unset', { ...base, insights: {} });
  await put('loan-blank', { ...base, insights: { bankLoan: '', loanBanks: 'Not specified' } });
  try {
    const listings = (await call('listings?limit=100')).data.listings;
    const byId = Object.fromEntries(listings.filter(p => ids.includes(p.id)).map(p => [p.id, p]));
    assert.deepEqual(Object.keys(byId).sort(), [...ids].sort());
    assert.equal(byId['loan-yes'].insights.bankLoan, 'Yes');
    assert.equal(byId['loan-yes'].insights.loanBanks, 'Test Bank, Sample Bank');
    assert.equal(byId['loan-no'].insights.bankLoan, 'No', 'a "No" answer is still passed on, so the property page can say so');
    assert.equal(byId['loan-no'].insights.loanBanks, undefined);
    assert.equal(byId['loan-unset'].insights.bankLoan, undefined, 'nothing is invented when the seller left it out');
    assert.equal(byId['loan-blank'].insights.bankLoan, undefined, 'empty answers are dropped');
    assert.equal(byId['loan-blank'].insights.loanBanks, undefined, 'placeholder words are dropped');
  } finally {
    await db.batch(ids.map(id => db.prepare('DELETE FROM seller_records WHERE id=?').bind(id)));
  }
});

test('promotional notifications: every new listing reaches buyers who leave promotions on, by inbox and phone, never twice', async () => {
  const register = async name => (await call('auth/register', { method: 'POST', body: { ...credentials, name, email: name + '@promo.test' } })).data;
  const on = await register('promo-on'), off = await register('promo-off'), oldApp = await register('promo-old-app'), matched = await register('promo-matched'), late = await register('promo-late');
  const seed = async (id, values = {}) => db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,'seller-one','property',?,1,?,?)")
    .bind(id, JSON.stringify({ title: 'Promo plot', type: 'Plot', city: 'Guntur', village: 'Promo village', purpose: 'Sale', status: 'Available', published: false, price: 1500000, area: 200, unit: 'sq yd', phone: '9876543210', ...values }), '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z').run();
  const publish = async id => {
    const row = await db.prepare('SELECT version FROM seller_records WHERE id=?').bind(id).first();
    const response = await mf.dispatchFetch('http://localhost:5173/api/workspace', { method: 'POST', headers: { 'x-test-seller': 'owner-one', 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'publish', id, version: row.version, published: true, authorized: true }) });
    assert.equal(response.status, 200, await response.text());
  };
  const inbox = async user => (await call('listing-alerts', { token: user.token })).data.alerts.filter(a => a.propertyId.startsWith('promo-'));
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: on.token, body: { enabled: true, promotions: true } })).status, 200);
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: off.token, body: { enabled: true, promotions: false } })).status, 200);
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: oldApp.token, body: { enabled: true } })).status, 200, 'older apps that do not send the switch still work');
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: on.token, body: { enabled: true, promotions: 'yes' } })).status, 400);
  // A buyer whose interests match gets the matching alert, not a second promotional one.
  await seed('promo-interest', { published: true });
  assert.equal((await call('property-interest', { method: 'POST', token: matched.token, body: { propertyId: 'promo-interest' } })).status, 200);
  await db.prepare("UPDATE buyer_interests SET started='2026-01-01T00:00:00Z' WHERE user_id=?").bind(matched.user.id).run();
  for (const user of [on, off]) assert.equal((await call('push-device', { method: 'POST', token: user.token, body: { token: `ExpoPushToken[${user.user.name}]` } })).status, 200);
  // Someone who joins after the listing went live is not told about it.
  await seed('promo-new');
  await db.prepare("UPDATE buyer_users SET created='2999-01-01T00:00:00.000Z' WHERE id=?").bind(late.user.id).run();
  await publish('promo-new');

  const [first] = await inbox(on);
  assert.equal(first?.propertyId, 'promo-new'); assert.equal(first.kind, 'promotions');
  assert.match(first.title, /^Just listed: plot in Guntur$/); assert.match(first.body, /Promo plot is now available for sale/);
  assert.deepEqual(await inbox(off), [], 'promotions turned off: nothing');
  assert.deepEqual((await inbox(oldApp)).map(a => [a.propertyId, a.kind]), [['promo-new', 'promotions']]);
  assert.deepEqual((await inbox(matched)).map(a => [a.propertyId, a.kind]), [['promo-new', 'listings']], 'one alert per buyer and property');
  assert.deepEqual(await inbox(late), []);
  await publish('promo-new');
  assert.equal((await inbox(on)).length, 1, 'publishing again never repeats it');

  // Phone delivery: queued for the buyer with promotions on, never for the one who turned them off.
  const jobs = async user => (await db.prepare('SELECT * FROM buyer_push_jobs WHERE token=?').bind(`ExpoPushToken[${user.user.name}]`).all()).results;
  assert.equal((await jobs(on)).length, 1); assert.equal((await jobs(off)).length, 0);
  await db.prepare("UPDATE buyer_push_jobs SET next_at=0 WHERE token=?").bind('ExpoPushToken[promo-on]').run();
  await mf.dispatchFetch('http://localhost:5173/_test/push');
  const sent = pushStub.messages.find(m => m.to === 'ExpoPushToken[promo-on]');
  assert.ok(sent, 'the promotional push is sent');
  assert.equal(sent.data.propertyId, 'promo-new'); assert.equal(sent.title, 'Just listed: plot in Guntur');
  // Turning promotions off stops pushes that are still waiting.
  await seed('promo-second');
  await publish('promo-second');
  assert.equal((await jobs(on)).length, 2);
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: on.token, body: { enabled: true, promotions: false } })).status, 200);
  await db.prepare("UPDATE buyer_push_jobs SET next_at=0 WHERE token=? AND done=0").bind('ExpoPushToken[promo-on]').run();
  const before = pushStub.messages.length;
  await mf.dispatchFetch('http://localhost:5173/_test/push');
  assert.ok(!pushStub.messages.slice(before).some(m => m.to === 'ExpoPushToken[promo-on]' && m.data?.propertyId === 'promo-second'), 'no push after the buyer turned promotions off');
  assert.ok((await jobs(on)).every(j => j.done === 1 || j.ticket), 'the waiting push is dropped');
});

test('seller notices: buyers opening and saving a published property reach its seller, without naming the buyer, once each', async () => {
  const register = async name => (await call('auth/register', { method: 'POST', body: { ...credentials, name, email: name + '@activity.test' } })).data;
  const buyer = await register('activity-buyer'), second = await register('activity-second');
  const seed = (id, workspace, values = {}) => db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,'property',?,1,?,?)")
    .bind(id, workspace, JSON.stringify({ title: 'Activity house ' + id, type: 'House', city: 'Tenali', village: 'Activity village', purpose: 'Sale', status: 'Available', published: true, price: 4000000, area: 150, unit: 'sq yd', ...values }), '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z').run();
  await seed('act-one', 'seller-one');
  await seed('act-draft', 'seller-one', { published: false });
  await seed('act-elsewhere', 'other-workspace');
  const workspace = async () => (await (await mf.dispatchFetch('http://localhost:5173/api/workspace', { headers: { 'x-test-seller': 'owner-one' } })).json());
  const mine = async () => (await workspace()).activity.filter(a => a.propertyId.startsWith('act-'));
  const save = async (user, saved) => {
    const state = (await call('state', { token: user.token })).data;
    const response = await call('state', { method: 'PUT', token: user.token, body: { saved, compared: [], drafts: [], version: state.version } });
    assert.equal(response.status, 200, JSON.stringify(response.data));
  };

  // Opening: one notice per counted view; a refresh within 30 minutes is not repeated.
  assert.equal((await call('property-interest', { method: 'POST', token: buyer.token, body: { propertyId: 'act-one' } })).status, 200);
  assert.equal((await call('property-interest', { method: 'POST', token: buyer.token, body: { propertyId: 'act-one' } })).status, 200);
  assert.equal((await call('property-interest', { method: 'POST', token: buyer.token, body: { propertyId: 'act-elsewhere' } })).status, 200);
  let list = await mine();
  assert.deepEqual(list.map(a => [a.kind, a.propertyId]), [['view', 'act-one']], 'another firm\'s property never shows up here');
  assert.ok(Number.isFinite(Date.parse(list[0].at)));

  // Saving: a notice the first time, the card count follows the shortlist, and unsaving then saving again is not announced twice.
  await save(buyer, ['act-one', 'act-draft', 'sample-12']);
  list = await mine();
  assert.deepEqual(list.filter(a => a.kind === 'save').map(a => a.propertyId), ['act-one'], 'drafts and sample listings are not announced');
  const card = async id => (await workspace()).records.find(r => r.id === id);
  assert.equal((await card('act-one')).saves, 1);
  await save(second, ['act-one']);
  assert.equal((await card('act-one')).saves, 2);
  await save(buyer, []);
  assert.equal((await card('act-one')).saves, 1, 'unsaving lowers the count');
  await save(buyer, ['act-one']);
  assert.equal((await card('act-one')).saves, 2);
  assert.equal((await mine()).filter(a => a.kind === 'save').length, 2, 'one save notice per buyer, ever');

  // The seller never receives who the buyer is.
  const raw = JSON.stringify(await workspace());
  for (const secret of [buyer.user.id, buyer.user.email, second.user.id, 'activity-buyer']) assert.ok(!raw.includes(secret), 'buyer identity must not reach the seller: ' + secret);

  // A failed shortlist save (stale version) records nothing.
  const stale = await call('state', { method: 'PUT', token: second.token, body: { saved: [], compared: [], drafts: [], version: 0 } });
  assert.equal(stale.status, 409);
  assert.equal((await card('act-one')).saves, 2);

  // Deleting the account removes the buyer from notices and counts.
  assert.equal((await call('auth/delete', { method: 'POST', token: buyer.token })).status, 200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM seller_activity WHERE buyer_id=?').bind(buyer.user.id).first()).n, 0);
  assert.equal((await card('act-one')).saves, 1);
  assert.deepEqual((await mine()).map(a => a.kind), ['save']);
});

test('Home Planner designs: save, list, open, update with version checks, delete, and isolation between buyers', async () => {
  const owner = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Planner Owner', email: 'planner.owner@example.test' } })).data;
  const other = (await call('auth/register', { method: 'POST', body: { ...credentials, name: 'Planner Other', email: 'planner.other@example.test' } })).data;
  const doc = { kind: 'ismart-house-plan', version: 1, name: 'Villa', unit: 'ft', plot: { w: 1524, h: 2133.6, setbacks: { N: 0, E: 0, S: 0, W: 0 }, road: 'E' }, grid: 15.24,
    floors: [{ id: 'fl_1', name: 'Ground', level: 0, height: 304.8, ext: 22.86, int: 11.43, rooms: [{ id: 'r_1', name: 'Living', kind: 'living', pts: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }] }], walls: [], openings: [], items: [], labels: [], dims: [] }] };
  const plan = { name: 'Villa on plot 12', input: { type: 'villa', width: 50, depth: 70 }, doc };
  assert.equal((await call('house-plans')).status, 401);
  // Create, then the same id again from a second device without the version is refused.
  const made = await call('house-plans/p_villa-1', { method: 'PUT', token: owner.token, body: plan });
  assert.equal(made.status, 200); assert.equal(made.data.version, 1);
  assert.equal((await call('house-plans/p_villa-1', { method: 'PUT', token: owner.token, body: plan })).status, 409);
  // Without an edited design (doc null) is fine too.
  assert.equal((await call('house-plans/p_house-2', { method: 'PUT', token: owner.token, body: { name: 'Small house', input: { type: 'house' } } })).status, 200);
  const list = (await call('house-plans', { token: owner.token })).data.plans;
  assert.deepEqual(list.map(p => p.id).sort(), ['p_house-2', 'p_villa-1']);
  assert.ok(list.every(p => !('doc' in p) && !('input' in p))); // the list stays small
  const opened = (await call('house-plans/p_villa-1', { token: owner.token })).data;
  assert.deepEqual(opened.doc, doc); assert.deepEqual(opened.input, plan.input); assert.equal(opened.name, plan.name);
  // Updates need the current version; a stale one is a conflict.
  assert.equal((await call('house-plans/p_villa-1', { method: 'PUT', token: owner.token, body: { ...plan, name: 'Renamed', version: 1 } })).data.version, 2);
  assert.equal((await call('house-plans/p_villa-1', { method: 'PUT', token: owner.token, body: { ...plan, version: 1 } })).status, 409);
  assert.equal((await call('house-plans/p_nothing', { method: 'PUT', token: owner.token, body: { ...plan, version: 3 } })).status, 404);
  // Another buyer sees none of it and cannot change it.
  assert.deepEqual((await call('house-plans', { token: other.token })).data.plans, []);
  assert.equal((await call('house-plans/p_villa-1', { token: other.token })).status, 404);
  assert.equal((await call('house-plans/p_villa-1', { method: 'PUT', token: other.token, body: { ...plan, version: 2 } })).status, 404);
  // Bad input is refused.
  assert.equal((await call('house-plans/bad%20id', { method: 'PUT', token: owner.token, body: plan })).status, 400);
  assert.equal((await call('house-plans/p_x', { method: 'PUT', token: owner.token, body: { ...plan, name: ' ' } })).status, 400);
  assert.equal((await call('house-plans/p_x', { method: 'PUT', token: owner.token, body: { ...plan, doc: { kind: 'other' } } })).status, 400);
  assert.equal((await call('house-plans/p_x', { method: 'PUT', token: owner.token, body: { ...plan, doc: { ...doc, floors: [{ ...doc.floors[0], items: new Array(2001).fill({}) }] } } })).status, 400);
  // A design up to 512 KiB is accepted; beyond that the request is too large.
  const big = { ...plan, doc: { ...doc, floors: [{ ...doc.floors[0], labels: Array.from({ length: 1500, }, (_, k) => ({ id: `l_${k}`, x: k, y: k, text: 'x'.repeat(200) })) }] } };
  assert.equal((await call('house-plans/p_big', { method: 'PUT', token: owner.token, body: big })).status, 200);
  assert.equal((await call('house-plans/p_x', { method: 'PUT', token: owner.token, body: { ...plan, padding: 'x'.repeat(530000) } })).status, 413);
  // Delete, and deleting the account removes the rest.
  assert.equal((await call('house-plans/p_house-2', { method: 'DELETE', token: owner.token })).status, 200);
  assert.equal((await call('house-plans/p_house-2', { token: owner.token })).status, 404);
  assert.equal((await call('auth/delete', { method: 'POST', token: owner.token, body: { password: credentials.password } })).status, 200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM buyer_house_plans WHERE user_id=?').bind(owner.user.id).first()).n, 0);
  // Preflight allows DELETE from the app.
  const pre = await mf.dispatchFetch('http://localhost:5173/api/buyer/house-plans/p_1', { method: 'OPTIONS', headers: { Origin: 'http://localhost:8081', 'Access-Control-Request-Method': 'DELETE' } });
  assert.match(pre.headers.get('access-control-allow-methods') || '', /DELETE/);
});

test('saved searches alert on new matches, price drops alert whoever saved the property, and both honour the buyer switches', async () => {
  const register = async name => (await call('auth/register', { method: 'POST', body: { ...credentials, name, email: name + '@search.test' } })).data;
  const hunter = await register('search-hunter'), other = await register('search-other');
  const seed = async (id, values = {}) => db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,'seller-one','property',?,1,?,?)")
    .bind(id, JSON.stringify({ title: 'Search plot', type: 'Plot', city: 'Guntur', village: 'Search village', purpose: 'Sale', status: 'Available', published: false, price: 4000000, area: 200, unit: 'sq yd', phone: '9876543210', ...values }), '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z').run();
  const publish = async id => {
    const row = await db.prepare('SELECT version FROM seller_records WHERE id=?').bind(id).first();
    const response = await mf.dispatchFetch('http://localhost:5173/api/workspace', { method: 'POST', headers: { 'x-test-seller': 'owner-one', 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'publish', id, version: row.version, published: true, authorized: true }) });
    assert.equal(response.status, 200, await response.text());
  };
  const inbox = async (user, kind) => (await call('listing-alerts', { token: user.token })).data.alerts.filter(a => a.kind === kind && a.propertyId.startsWith('srch-'));

  // Saving: validation, de-duplication and ownership.
  const body = { name: 'Plots in Guntur under 50L', city: 'Guntur', type: 'Plot', purpose: 'sale', minPrice: 0, maxPrice: 5000000 };
  assert.equal((await call('saved-searches', { method: 'POST', body })).status, 401);
  assert.equal((await call('saved-searches', { method: 'POST', token: hunter.token, body: { city: '', type: '', purpose: '' } })).status, 400, 'an empty search is refused');
  assert.equal((await call('saved-searches', { method: 'POST', token: hunter.token, body: { ...body, purpose: 'lease' } })).status, 400);
  const made = await call('saved-searches', { method: 'POST', token: hunter.token, body });
  assert.equal(made.status, 201); assert.equal(made.data.search.city, 'guntur');
  assert.equal((await call('saved-searches', { method: 'POST', token: hunter.token, body })).status, 409, 'the same search twice is refused');
  assert.equal((await call('saved-searches', { method: 'PUT', token: other.token, body: { enabled: false } })).status, 404);
  assert.equal((await call('saved-searches/' + made.data.search.id, { method: 'DELETE', token: other.token })).status, 404, "nobody else can delete a buyer's search");
  assert.deepEqual((await call('saved-searches', { token: hunter.token })).data.searches.map(s => s.id), [made.data.search.id]);
  assert.equal((await call('push-device', { method: 'POST', token: hunter.token, body: { token: 'ExpoPushToken[search-hunter]' } })).status, 200);

  // New listings: a match is announced once; a dearer plot or another city is not.
  await seed('srch-match'); await seed('srch-dear', { price: 9000000 }); await seed('srch-other-city', { city: 'Vijayawada' });
  for (const id of ['srch-match', 'srch-dear', 'srch-other-city']) await publish(id);
  const found = await inbox(hunter, 'savedSearches');
  assert.deepEqual(found.map(a => a.propertyId), ['srch-match']);
  assert.match(found[0].body, /Plots in Guntur under 50L/);
  await publish('srch-match');
  assert.equal((await inbox(hunter, 'savedSearches')).length, 1, 'publishing again never repeats it');
  assert.deepEqual(await inbox(other, 'savedSearches'), []);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM buyer_event_push_jobs WHERE token='ExpoPushToken[search-hunter]'").first()).n, 1, 'one push is queued');

  // Pausing a search stops its alerts.
  assert.equal((await call('saved-searches/' + made.data.search.id, { method: 'PUT', token: hunter.token, body: { enabled: false } })).status, 200);
  await seed('srch-paused'); await publish('srch-paused');
  assert.equal((await inbox(hunter, 'savedSearches')).length, 1);

  // Price drops: tell whoever saved the property, only when republished cheaper.
  const state = async user => (await call('state', { token: user.token })).data;
  for (const user of [hunter, other]) assert.equal((await call('state', { method: 'PUT', token: user.token, body: { saved: user === hunter ? ['srch-match'] : [], compared: [], drafts: [], version: (await state(user)).version } })).status, 200);
  const edit = async (id, price) => {
    const row = await db.prepare('SELECT version,payload FROM seller_records WHERE id=?').bind(id).first();
    await db.prepare('UPDATE seller_records SET payload=?,version=version+1 WHERE id=?').bind(JSON.stringify({ ...JSON.parse(row.payload), price }), id).run();
  };
  await edit('srch-match', 3600000); await publish('srch-match');
  const drops = await inbox(hunter, 'priceDrops');
  assert.equal(drops.length, 1); assert.match(drops[0].body, /₹36 L, down from ₹40 L \(10% lower\)/);
  assert.deepEqual(await inbox(other, 'priceDrops'), [], 'only buyers who saved it');
  await edit('srch-match', 3800000); await publish('srch-match');
  assert.equal((await inbox(hunter, 'priceDrops')).length, 1, 'a price rise is not announced');

  // The buyer's switch for price drops is honoured.
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: hunter.token, body: { enabled: true, savedSearches: true, priceDrops: false, visitReminders: true } })).status, 200);
  await edit('srch-match', 3000000); await publish('srch-match');
  assert.equal((await call('listing-alert-preferences', { method: 'PUT', token: hunter.token, body: { enabled: true, savedSearches: 'yes', priceDrops: true, visitReminders: true } })).status, 400);
  assert.equal((await call('saved-searches/' + made.data.search.id, { method: 'DELETE', token: hunter.token })).status, 200);
  assert.deepEqual((await call('saved-searches', { token: hunter.token })).data.searches, []);
});

test('court case by CNR: signed-in people only, all its details, a repeat is free and new lookups are limited', async () => {
  const buyer = (await call('auth/register', { method: 'POST', body: { name: 'Court Buyer', email: 'court@example.test', password: 'a-long-test-password-321' } })).data.token;
  const look = (cnr, options = { token: buyer }) => call('court/case?' + new URLSearchParams({ cnr }), options);
  assert.deepEqual((await call('court/status')).data, { enabled: true });
  assert.deepEqual((await call('court/status', { headers: { 'x-test-court-off': '1' } })).data, { enabled: false });
  assert.equal((await look('APGN010001232024', { token: buyer, headers: { 'x-test-court-off': '1' } })).status, 503);
  assert.equal((await look('APGN010001232024', {})).status, 401);
  assert.equal((await look('123')).status, 400);
  const found = await look('apgn01-000123-2024');
  assert.equal(found.status, 200);
  assert.deepEqual([found.data.status, found.data.court, found.data.nextHearing, found.data.orders], ['Pending', 'Civil Court, Guntur', '2027-01-04', 2]);
  assert.deepEqual([found.data.petitioners, found.data.respondents], [['Asha Example'], ['Example Estates']]);
  assert.deepEqual([found.data.caseNumber, found.data.filingNumber, found.data.registrationNumber, found.data.acts, found.data.firstHearing],
    ['202400001232024', '145/2024', '123/2024', 'Transfer of Property Act | Section 54', '2024-03-01']);
  assert.deepEqual(found.data.orderList, [{ date: '2026-11-02', type: 'Final order' }, { date: '2024-03-01', type: 'Interim order' }]);
  assert.deepEqual(found.data.hearings, [{ date: '2026-11-02', purpose: 'Evidence', note: 'Heard. Put up on date fixed' }, { date: '2024-03-01', purpose: 'Appearance' }]);
  assert.deepEqual([found.data.judges, found.data.petitionerAdvocates, found.data.respondentAdvocates, found.data.linked], [['Judge Example'], ['Adv. Example'], [], ['IA/5/2024']]);
  assert.deepEqual([found.data.courtNo, found.data.contested, found.data.category, found.data.days, found.data.applications, found.data.lastHearing, found.data.fir],
    ['2', 'Uncontested', 'Civil / Land', '929', undefined, '2026-11-02', '273/2018, Thullur']);
  const kept = (await db.prepare("SELECT payload FROM seller_records WHERE kind='register' AND payload LIKE '%court-case%'").all()).results;
  assert.equal(kept.length, 1);
  assert.equal((await look('APGN010001232024', { headers: { 'x-test-seller': 'owner-one' } })).status, 200, 'a signed-in seller can check too');
  assert.equal(court.calls.length, 1, 'a repeat is free');
  // A kept case past its day is removed by the next new lookup.
  await db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES('ipr_old_case','register-cache','register',?,1,?,?)")
    .bind(JSON.stringify({ key: 'court-case:v3:APGN010009992020', fetchedAt: '2020-01-01T00:00:00.000Z', data: {} }), '2020-01-01T00:00:00.000Z', '2020-01-01T00:00:00.000Z').run();
  court.found = 'APGN010001242024';
  assert.equal((await look('APGN010001242024')).status, 200);
  assert.equal(await db.prepare("SELECT id FROM seller_records WHERE id='ipr_old_case'").first(), null);
  assert.equal((await look('APGN010001232024')).status, 200);
  assert.equal(court.calls.length, 2, 'a case kept today stays');
  for (let i = 0; i < 8; i++) assert.equal((await look('APGN0100000' + i + '2024')).status, 404);
  assert.equal((await look('APGN010000992024')).status, 429, '10 new lookups a day');
  assert.equal((await look('APGN010001232024')).status, 200, 'a kept answer still opens');
});


test('court case search: by party, advocate, judge, act or text, with the details of each case', async () => {
  // Signed in as a seller: the suite has used up its sign-ins by this point.
  const search = (query, options = { headers: { 'x-test-seller': 'owner-one' } }) => call('court/search?' + new URLSearchParams(query), options);
  assert.equal((await search({ by: 'party', words: 'Example Company' }, {})).status, 401);
  assert.equal((await search({ by: 'owner', words: 'Example Company' })).status, 400);
  assert.equal((await search({ by: 'party', words: 'ab' })).status, 400);
  for (const [by, field] of [['party', 'litigants'], ['advocate', 'advocates'], ['judge', 'judges'], ['act', 'actsAndSections'], ['text', 'query']]) {
    const found = await search({ by, words: 'Example Words', state: 'AP' });
    assert.equal(found.status, 200);
    assert.deepEqual(court.query, { [field]: 'Example Words', pageSize: '10', stateCodes: 'AP' });
    assert.equal(found.data.total, 12);
    assert.equal(found.data.cases[0].cnr, 'APGN010001232024');
    const [c] = found.data.cases;
    assert.deepEqual([c.court, c.type, c.petitioners, c.respondents, c.judges, c.petitionerAdvocates, c.acts, c.category],
      ['District Court, Guntur', 'Original Suit', ['Asha Example'], ['Example Estates'], ['Judge Example'], ['Adv. Example'], 'Transfer of Property Act - Section 54', 'Land matters']);
  }
  const before = court.calls.length;
  assert.equal((await search({ by: 'text', words: 'example words', state: 'AP' })).status, 200);
  assert.equal(court.calls.length, before, 'a repeat is free');
  const kept = (await db.prepare("SELECT * FROM seller_records WHERE kind='register' AND payload LIKE '%APGN01%'").all()).results;
  assert.doesNotMatch(JSON.stringify(kept), /Example Words/i);
});

test('a plot search shows only the survey number asked for, or its sub-divisions', async () => {
  const found = await call('register/tool?' + new URLSearchParams({ tool: 'village-plots', state: 'Andhra Pradesh', lgd_code: '589123', plot: '123/2A' }), { headers: { 'x-test-seller': 'owner-one' } });
  assert.equal(found.status, 200);
  assert.deepEqual(found.data.data.matches.map(x => x.plot_no), ['123/2A']);
  const part = await call('register/tool?' + new URLSearchParams({ tool: 'village-plots', state: 'Andhra Pradesh', lgd_code: '589123', plot: '123/2B' }), { headers: { 'x-test-seller': 'owner-one' } });
  assert.deepEqual(part.data.data.matches.map(x => x.plot_no), ['123'], 'only the main number is offered');
  assert.match(part.data.data.note, /123\/2B has no land record/);
  assert.ok(!part.data.data.related && !part.data.data.subdivision);
});

test('a government record view costs 10 coins, a kept answer is free, and the history shows the view', async () => {
  const listing = { title: 'Coin view plot', type: 'Plot', purpose: 'Sale', price: 1000000, area: 100, unit: 'sq yd', city: 'Amaravati', village: 'Rayapudi', mandal: 'Thullur', district: 'Guntur', survey: '77/1', published: true, status: 'Available', insights: { rera: 'P00000000077' } };
  await db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES('register-coins','seller-one','property',?,1,?,?)").bind(JSON.stringify(listing), '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z').run();
  // Login is limited per email, so a session for the shared account is stored directly (the app keeps only a hash of the token).
  const token = Array.from({ length: 64 }, (_, i) => '0123456789abcdef'[(i * 7 + 3) % 16]).join('');
  const sharedId = (await db.prepare('SELECT id FROM buyer_users WHERE email=?').bind(credentials.email).first()).id;
  await db.prepare('INSERT INTO buyer_sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(createHash('sha256').update(token).digest('hex'), sharedId, Date.now() + 86400000).run();
  await coinBuyer(null, 25);
  const id = (await db.prepare("SELECT id FROM buyer_users WHERE email=?").bind(credentials.email).first()).id;
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind(id).first()).balance;

  const first = await call('register/rera?id=register-coins', { token });
  assert.equal(first.status, 200);
  assert.equal(await balance(), 15, 'the first view takes 10 coins');
  await call('register/rera?id=register-coins', { token });
  assert.equal(await balance(), 15, 'a kept answer costs nothing');
  const history = await call('coins/history', { token });
  assert.ok(history.data.entries.some(e => e.reason === 'register-view' && e.delta === -10), 'the view is in the wallet history');

  // Not enough coins for a new lookup: the view is refused and nothing is taken.
  await grantCoins(credentials.email, 5);
  const refused = await call('register/rates?id=register-coins', { token });
  assert.equal(refused.status, 402);
  assert.equal(await balance(), 5, 'a refused view takes no coins');
});

test('a land record costs a buyer 37 coins once, other records 3, and opening one again is free', async () => {
  const token = await directBuyer('record-views-buyer-one', 'record-views@example.test', 74);
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind('record-views-buyer-one').first()).balance;
  const open = (view, plot, as = token) => call('register/tool?' + new URLSearchParams({ tool: 'village-plots', view, state: 'Andhra Pradesh', lgd_code: '589123', plot }), { token: as });

  const first = await open('land-record', '123/2A');
  assert.equal(first.status, 200);
  assert.equal(await balance(), 37, 'a land record takes 37 coins, even when the answer is already kept');
  assert.equal((await open('land-record', ' 123/2a ')).status, 200);
  assert.equal(await balance(), 37, 'the same record again is free');
  assert.equal((await open('land-record', '123/2B')).status, 200);
  assert.equal(await balance(), 37, 'another number offered instead is not charged');
  assert.equal((await open('court-cases', '123/2A')).status, 200);
  assert.equal(await balance(), 34, 'another tile is another record');
  assert.equal((await open('land-record', '124')).status, 402, 'a new land record needs 37 coins');
  assert.equal(await balance(), 34);
  assert.equal((await open('land-record', '123/2A')).status, 200, 'a paid record still opens without enough coins');
  const history = await call('coins/history', { token });
  assert.deepEqual(history.data.entries.filter(e => e.reason === 'register-view').map(e => e.delta).sort((a, b) => a - b), [-37, -3]);
});

test('a RERA project or agent costs a buyer 5 coins once', async () => {
  const token = await directBuyer('rera-views-buyer-id', 'rera-views@example.test', 12);
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind('rera-views-buyer-id').first()).balance;
  const open = (tool, view, reg_no) => call('register/tool?' + new URLSearchParams({ tool, view, state: 'Andhra Pradesh', reg_no }), { token });
  for (const [tool, view, reg] of [['rera-project', 'rera-project', 'P02200012345'], ['rera-agents', 'rera-agent', 'A06102600327']]) {
    assert.equal((await open(tool, view, reg)).status, 200);
    assert.equal((await open(tool, view, reg)).status, 200);
  }
  assert.equal(await balance(), 2, '5 coins each, and opening again is free');
});

test('property history takes 3 coins, and 3 more for each of its deeds and court cases', async () => {
  const token = await directBuyer('history-buyer-id-x', 'history-sections@example.test', 11);
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind('history-buyer-id-x').first()).balance;
  const history = extra => call('register/tool?' + new URLSearchParams({ tool: 'plot-lookup', view: 'property-history', state: 'Andhra Pradesh', village: 'Rayapudi', plot: '41', ...extra }), { token });
  const first = await history({});
  assert.equal(first.status, 200);
  assert.equal(await balance(), 8);
  assert.deepEqual(first.data.locked, [{ id: 'deeds', count: 1 }, { id: 'cases', count: 1 }]);
  assert.ok(!first.data.data.deeds && !first.data.data.court_cases && 'charges' in first.data.data, 'unpaid sections are not sent');
  const deeds = await history({ unlock: 'deeds' });
  assert.equal(await balance(), 5);
  assert.ok(deeds.data.data.deeds && !deeds.data.data.court_cases);
  assert.equal((await history({ unlock: 'deeds' })).status, 200);
  assert.equal(await balance(), 5, 'a section is paid once');
  const all = await history({ unlock: 'cases' });
  assert.equal(await balance(), 2);
  assert.deepEqual(all.data.locked, []);
  assert.ok((await history({})).data.data.court_cases, 'opening again shows what was paid for');
  assert.equal(await balance(), 2);
  const short = await call('register/tool?' + new URLSearchParams({ tool: 'tax', view: 'city-tax', state: 'Andhra Pradesh', id: '1046000001' }), { token });
  assert.equal(short.status, 402, 'an answer with a note is still charged');
});

// A buyer made directly in the test database, with a signed-in session (no registration or login, so the account limits are not used).
async function directBuyer(id, email, coins) {
  await db.prepare("INSERT INTO buyer_users(id,email,name,password_hash,salt,created) VALUES(?,?,?,?,?,?)").bind(id, email, 'Direct Buyer', 'x', 'x', '2026-12-01T00:00:00Z').run();
  const token = Array.from({ length: 64 }, (_, i) => 'fedcba9876543210'[(i * 5 + id.length) % 16]).join('');
  await db.prepare('INSERT INTO buyer_sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(createHash('sha256').update(token).digest('hex'), id, Date.now() + 86400000).run();
  await db.prepare("INSERT OR REPLACE INTO buyer_coin_accounts(user_id,balance) VALUES(?,?)").bind(id, coins).run();
  return token;
}

test('Airaa: the first 2 replies are free, then each reply asks first and costs 3 coins; Gemini failing refunds it', async () => {
  const token = await directBuyer('airaa-free-buyer', 'airaa-free@example.test', 10);
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind('airaa-free-buyer').first()).balance;
  ai.answer = JSON.stringify({ reply: 'Free answer.', search: null }); ai.calls.length = 0;
  for (let i = 0; i < 2; i++) assert.equal((await call('chat', { method: 'POST', token, body: { message: 'hello ' + i } })).status, 200);
  assert.equal(await balance(), 10, 'the first two replies cost nothing');

  const asked = await call('chat', { method: 'POST', token, body: { message: 'third question' } });
  assert.equal(asked.status, 428, 'the app is asked before a paid reply');
  assert.match(asked.data.error, /3 coins/);
  assert.equal(await balance(), 10); assert.equal(ai.calls.length, 2, 'Gemini is not called until the buyer agrees');

  const paid = await call('chat', { method: 'POST', token, body: { message: 'third question', payWith: true } });
  assert.equal(paid.status, 200); assert.equal(paid.data.reply, 'Free answer.');
  assert.equal(await balance(), 7, 'a paid reply takes 3 coins');

  // Gemini fails on a paid reply: the coins come back.
  ai.down = ['generativelanguage.googleapis.com'];
  const failed = await call('chat', { method: 'POST', token, body: { message: 'fourth question', payWith: true } });
  assert.equal(failed.status, 200); assert.match(failed.data.reply, /could not answer/);
  assert.equal(await balance(), 7, 'a failed reply is refunded');
  ai.down = [];

  await db.prepare("UPDATE buyer_coin_accounts SET balance=0 WHERE user_id=?").bind('airaa-free-buyer').run();
  const broke = await call('chat', { method: 'POST', token, body: { message: 'fifth question', payWith: true } });
  assert.equal(broke.status, 402, 'no coins, no reply');
});

test('future price trends: 5 coins after asking, refunded when the forecast service is not reachable', async () => {
  const token = await directBuyer('trends-buyer', 'trends-buyer@example.test', 12);
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind('trends-buyer').first()).balance;
  const trends = (body) => call('trends/forecast', { method: 'POST', token, body: { prices: [100, 110, 121], years: 10, ...body } });
  const asked = await trends({});
  assert.equal(asked.status, 428); assert.match(asked.data.error, /5 coins/);
  assert.equal(await balance(), 12, 'nothing is taken before the buyer agrees');

  // Forecast service not set up: the coins are not taken.
  delete process.env.PRICE_PREDICTION_API_URL;
  assert.equal((await trends({ payWith: true })).status, 503);
  assert.equal(await balance(), 12);

  // Forecast service unreachable: the coins are taken and then refunded.
  process.env.PRICE_PREDICTION_API_URL = 'http://127.0.0.1:9';
  try {
    const failed = await trends({ payWith: true });
    assert.equal(failed.status, 502); assert.match(failed.data.error, /No coins were taken/);
    assert.equal(await balance(), 12, 'a failed forecast is refunded');
  } finally { delete process.env.PRICE_PREDICTION_API_URL; }

  await db.prepare("UPDATE buyer_coin_accounts SET balance=3 WHERE user_id=?").bind('trends-buyer').run();
  assert.equal((await trends({ payWith: true })).status, 402, 'not enough coins for a forecast');
  assert.equal((await call('trends/forecast', { method: 'POST', body: { prices: [1, 2], payWith: true } })).status, 401, 'signed-in buyers only');
});

test('starting a chat with a seller: 10 coins once per property, asked first, free when the chat exists', async () => {
  const token = await directBuyer('chat-unlock-buyer', 'chat-unlock-buyer@example.test', 12);
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind('chat-unlock-buyer').first()).balance;
  const unlock = (propertyId, body = {}) => call('enquiries/unlock', { method: 'POST', token, body: { propertyId, ...body } });

  const asked = await unlock('public-one');
  assert.equal(asked.status, 428); assert.match(asked.data.error, /10 coins/);
  assert.equal(await balance(), 12, 'nothing is taken before the buyer agrees');

  const paid = await unlock('public-one', { payWith: true });
  assert.equal(paid.status, 200); assert.equal(paid.data.charged, true);
  assert.equal(await balance(), 2);

  const again = await unlock('public-one', { payWith: true });
  assert.equal(again.status, 200); assert.equal(again.data.charged, false, 'the same property is not charged twice');
  assert.equal(await balance(), 2);

  assert.equal((await unlock('public-two', { payWith: true })).status, 402, 'not enough coins for a second property');
  assert.equal(await balance(), 2);
});

test('paid requests: a chat cannot be opened for free, Airaa needs a signed-in person, and parallel report views charge once', async () => {
  const token = await directBuyer('paid-only-buyer', 'paid-only@example.test', 40);
  const balance = async () => (await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id='paid-only-buyer'").first()).balance;
  const enquiry = { propertyId: 'public-one', message: 'Is this available?', requestId: 'paid-only-request' };
  assert.equal((await call('enquiries', { method: 'POST', token, unpaid: true, body: enquiry })).status, 402, 'the message itself is refused without the unlock');
  assert.equal((await call('chat', { method: 'POST', body: { message: 'hello' } })).status, 401);

  const listing = { title: 'Parallel plot', type: 'Plot', purpose: 'Sale', price: 1000000, area: 100, unit: 'sq yd', city: 'Amaravati', village: 'Rayapudi', mandal: 'Thullur', district: 'Guntur', survey: '88/1', published: true, status: 'Available', insights: { rera: 'P00000000088' } };
  await db.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES('register-parallel','seller-one','property',?,1,?,?)").bind(JSON.stringify(listing), '2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z').run();
  const views = await Promise.all([1, 2, 3].map(() => call('register/rera?id=register-parallel', { token })));
  assert.deepEqual(views.map(v => v.status), [200, 200, 200]);
  assert.equal(await balance(), 30, 'three taps at once are one paid view');
});

test('Airaa never sends contact or identity numbers to the AI service', async () => {
  const token = await directBuyer('private-buyer', 'private-buyer@example.test', 10);
  ai.answer = JSON.stringify({ reply: 'Noted.', search: null }); ai.calls.length = 0;
  assert.equal((await call('chat', { method: 'POST', token, body: { message: 'Call me on 98765 43210 or mail someone@example.test, PAN ABCDE1234F, Aadhaar 1234 5678 9012. Plots under 5000000?', history: [{ from: 'user', text: 'my number is +91 9876543210' }] } })).status, 200);
  const sent = JSON.stringify(ai.calls.map(c => c.body));
  for (const secret of ['98765 43210', '9876543210', 'someone@example.test', 'ABCDE1234F', '1234 5678 9012']) assert.ok(!sent.includes(secret), secret);
  assert.ok(sent.includes('5000000'), 'prices are kept');
});

test('a voice recording above the ordinary request size is accepted, and a far larger one is not', async () => {
  const token = await directBuyer('voice-recording-size-buyer', 'voice-size@example.test', 0);
  const send = size => call('transcribe', { method: 'POST', token, body: { audio: 'A'.repeat(size), mime: 'audio/aac', lang: 'en' } });
  const before = process.env.GEMINI_API_KEY; process.env.GEMINI_API_KEY = 'test-gemini-key'; ai.calls.length = 0;
  try {
    await send(1_200_000);
    assert.equal(ai.calls.length, 1, 'the recording reaches the speech service');
    assert.equal((await send(3_200_000)).status, 413);
    assert.equal(ai.calls.length, 1);
  } finally { if (before === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = before; }
});

test('deleting an account also clears its Airaa messages and property views', async () => {
  const token = await directBuyer('forget-me', 'forget-me@example.test', 10);
  ai.answer = JSON.stringify({ reply: 'Hello.', search: null });
  await call('chat', { method: 'POST', token, body: { message: 'remember this sentence' } });
  await call('property-interest', { method: 'POST', token, body: { propertyId: 'public-one' } });
  assert.equal((await call('auth/delete', { method: 'POST', token })).status, 200);
  const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(t => t.name).filter(n => /airaa|property_view/.test(n));
  assert.ok(tables.length >= 2);
  for (const table of tables) assert.ok(!JSON.stringify((await db.prepare(`SELECT * FROM ${table}`).all()).results).includes('forget-me'), table);
});

test('accepting an enquiry and planning a follow-up keep their own dates when more messages arrive', async () => {
  const token = await directBuyer('dates-buyer', 'dates-buyer@example.test', 0);
  await db.prepare("INSERT OR IGNORE INTO seller_workspaces(id,name,created) VALUES('seller-one','Seller one','2026-01-01T00:00:00Z')").run();
  await db.prepare("INSERT INTO seller_members(workspace_id,user_id,email,name,role,active,joined) VALUES('seller-one','dates-seller','dates-seller@example.test','Dates Seller','owner',1,'2026-01-01T00:00:00Z')").run();
  const id = (await call('enquiries', { method: 'POST', token, body: { propertyId: 'public-two', message: 'Dates please.', requestId: 'dates-request-1' } })).data.id;
  const seller = body => mf.dispatchFetch('http://local/api/workspace', { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-test-seller': 'dates-seller' }, ...(body ? { body: JSON.stringify(body) } : {}) }).then(r => r.json());
  const mine = async () => (await call('enquiries', { token })).data.enquiries.find(e => e.id === id);
  const row = async () => { const r = await db.prepare('SELECT payload,version FROM seller_records WHERE id=?').bind(id).first(); return { version: r.version, data: JSON.parse(r.payload) }; };
  assert.equal((await mine()).statusAt, '');
  const first = await row(), accepted = await seller({ action: 'save', kind: 'enquiry', id, version: first.version, data: { ...first.data, status: 'Accepted' } });
  if (accepted.error) return assert.fail(accepted.error);
  const at = (await mine()).statusAt;
  assert.ok(Date.parse(at));
  const next = await row();
  await seller({ action: 'save', kind: 'enquiry', id, version: next.version, data: { ...next.data, messages: [...next.data.messages, { body: 'Hello from the seller' }] } });
  const after = await mine();
  assert.equal(after.statusAt, at); assert.equal(after.messages.at(-1).body, 'Hello from the seller');
});

test('PostgreSQL: JSON fields are read through a table alias too', async () => {
  const { postgresSql } = await import('../../frontend/shared/seller-lib/render-postgres.mjs');
  const sql = postgresSql("SELECT json_extract(v.payload,'$.status') FROM seller_records v WHERE json_extract(payload,'$.buyerId')=?");
  assert.ok(!/json_extract/i.test(sql), sql); assert.match(sql, /v\.payload/); assert.match(sql, /\$1/);
});

test('coin purchases: a pack is added once, can be sent again after a lost reply, and cannot be used again by a new account', async () => {
  const keyFile = persist + '/play-key.json';
  writeFileSync(keyFile, JSON.stringify({ client_email: 'play@example.test', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) }));
  process.env.GOOGLE_PLAY_PACKAGE_NAME = 'test.package'; process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = keyFile;
  try {
    const token = await directBuyer('play', 'play-buyer@example.test', 0);
    const buy = (who, purchaseToken = 'play-token-1') => call('coins/purchase', { method: 'POST', token: who, body: { productId: 'coins_100', purchaseToken } });
    const first = await buy(token);
    assert.equal(first.status, 200); assert.deepEqual([first.data.credited, first.data.balance], [true, 100]);
    const again = await buy(token);
    assert.equal(again.status, 200); assert.deepEqual([again.data.credited, again.data.balance], [false, 100], 'sending it again adds nothing');
    const both = await Promise.all([buy(token, 'play-token-2'), buy(token, 'play-token-2')]);
    assert.equal(both.filter(r => r.data.credited).length, 1); assert.equal(Math.max(...both.map(r => r.data.balance)), 200);

    // The old account is deleted: its purchase must not give coins to a new one.
    assert.equal((await call('auth/delete', { method: 'POST', token })).status, 200);
    const fresh = await directBuyer('play-two', 'play-two@example.test', 0), reused = await buy(fresh);
    assert.notEqual(reused.data.credited, true);
    assert.equal((await call('coins', { token: fresh })).data.balance, 0);
  } finally { delete process.env.GOOGLE_PLAY_PACKAGE_NAME; delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON; }
});
