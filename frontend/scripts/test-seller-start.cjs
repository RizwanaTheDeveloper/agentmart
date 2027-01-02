// The Overview shown at once when a buyer switches to Seller: what is kept on the phone for it, and when it steps aside.
// Run from frontend/: npm run test:seller-start
require('./ts-resolve.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { startCopy, readReply, listed, tapsRecord } = require('../buyer/src/seller/lib/start-copy.ts');
const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');

const data = {
  workspace: { id: 'w', name: 'Realty', secret: 'PRIVATE' }, user: { userId: 'app_u1', name: 'Seller', email: 's@example.test', role: 'owner', active: 1 }, members: [{ email: 'PRIVATE' }], activity: [{ text: 'PRIVATE' }],
  records: [
    { kind: 'property', id: 'p1', title: 'Plot', type: 'Plot', price: 5, published: true, description: 'PRIVATE', photos: ['https://cdn.test/a.jpg', 'data:image/png;base64,PRIVATE'], video: 'data:PRIVATE' },
    { kind: 'property', id: 'p2', title: 'House', photo: '/ads/b.jpg' },
    { kind: 'enquiry', id: 'e1', name: 'Buyer', phone: 'PRIVATE', email: 'PRIVATE', note: 'PRIVATE', messages: [{ body: 'PRIVATE' }], propertyId: 'p1', status: 'Pending', stage: 'New interest' },
    { kind: 'document', id: 'd1', name: 'PRIVATE' },
  ],
};

test('only what Overview shows is kept: no phones, messages, notes, documents or built-in photos', () => {
  const copy = startCopy(data);
  assert.doesNotMatch(JSON.stringify(copy), /PRIVATE/);
  assert.deepEqual(copy.records.map(r => r.id), ['p1', 'p2', 'e1']);
  assert.deepEqual([copy.records[0].photos, copy.records[1].photos, copy.records[0].video], [['https://cdn.test/a.jpg'], ['/ads/b.jpg'], undefined]);
});

test('a reply counts only for the signed-in account', () => {
  assert.ok(readReply(JSON.stringify(data), 'u1'));
  for (const [text, account] of [[JSON.stringify(data), 'u2'], [JSON.stringify(data), ''], ['{"error":"no"}', 'u1'], ['<html>', 'u1']]) assert.equal(readReply(text, account), null);
});

test('a tap on a property or enquiry is tied to the list it was made on; the bars are not', () => {
  assert.equal(listed(startCopy(data)), listed(data), 'the kept copy lists the same records in the same order');
  assert.notEqual(listed(data), listed({ ...data, records: data.records.slice(1) }));
  assert.equal(listed(null), '');
  assert.deepEqual(['.overview-page .property-grid .card-title', '.overview-page .drafts-review .followup-row', '.mobile-nav button', '.overview-page .metric'].map(tapsRecord), [true, true, false, false]);
});

test('the native screens get their records from the server replies, not from a copy the page keeps for itself', () => {
  const reporter = read('buyer/src/seller/web-view/slot-reporter.ts'), view = read('buyer/src/seller/web-view/SellerDomView.tsx');
  assert.doesNotMatch(reporter, /seller-workspace-cache/, 'the page no longer keeps its records there');
  assert.match(view, /url\.pathname === '\/api\/workspace'\) keepReply\(/);
  assert.match(view, /const slot = screen && data \? \{ \.\.\.screen, data \} : null/);
  assert.match(read('seller/app/studio.tsx'), /fetch\('\/api\/workspace',\{cache:'no-store'/, 'the page still loads its records from there');
});

test('a role change that finishes before the page has started does not call it yet', () => {
  const view = read('buyer/src/seller/web-view/SellerDomView.tsx');
  assert.match(view, /dom\.current\?\.run\?\.\(script\)/, 'no command is called before the page has registered it');
  assert.doesNotMatch(view, /dom\.current\??\.run\(/);
  assert.match(view, /if \(!heard\) return;[\s\S]{0,260}if \(!roleReady\) return;\s+page\.current\.injectJavaScript\(WAKE\)/, 'the page is told only once it is there and the role has changed');
});

test('the page reports its own loading and sign-in states, which decide when the instant Overview goes', () => {
  const studio = read('seller/app/studio.tsx'), reporter = read('buyer/src/seller/web-view/slot-reporter.ts');
  assert.match(studio, /<main [^\n]*'workspace-page'[^\n]*\{loading&&!data\?<div className="loading">[^\n]*:!data\?<div className="signin-page">/);
  assert.match(reporter, /':scope > \.loading'/); assert.match(reporter, /':scope > \.signin-page'/);
  assert.match(read('buyer/src/seller/web-view/SellerDomView.tsx'), /ready = !loading && \(!signIn \|\| settled\)/);
});

test('Seller Studio waits behind the Buyer app without acting there, and no loading screen is drawn', () => {
  const view = read('buyer/src/seller/web-view/SellerDomView.tsx'), host = read('buyer/src/seller/web-view/SellerHost.tsx');
  assert.match(read('buyer/src/app/_layout.tsx'), /<\/Stack><SellerHost \/>/, 'it lives outside the pages, so leaving /seller keeps it');
  assert.match(view, /<SellerDomScreen key=\{account\}/, 'a role change does not start the page again');
  assert.match(view, /if \(!visible \|\| device\.current\?\.\(message\)\) return;[\s\S]*agentmart:signout/, 'out of sight it cannot navigate or sign out');
  assert.match(view, /\{visible && <>[^\n]*<SellerDevice /, 'purchases and the microphone are only handled on screen');
  assert.match(host, /if \(!visible && !\(warm && sellerBefore\)\) return null/, 'people who never sell do not get it');
  assert.doesNotMatch(read('buyer/src/seller/components/SellerStart.tsx'), /ActivityIndicator/);
  assert.match(read('buyer/src/seller/web-view/SellerDomApp.tsx'), /\.workspace-page > \.loading \{ visibility: hidden/);
});
