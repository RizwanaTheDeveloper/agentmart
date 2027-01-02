// Checks how the apps wire the notification switches: the buyer's Promotional notifications switch,
// and the seller's Property views / Property saves notices. The server side is tested in backend/tests/buyer-api.test.mjs.
// Run from frontend/: npm run test:notifications
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');

test('buyer: Promotional notifications is a working switch, on by default, stored with the other choices', () => {
  const prefs = read('buyer/src/buyer-settings.ts');
  assert.match(prefs, /promotions: boolean/);
  assert.match(prefs, /defaultNotificationPrefs[^;]*promotions: true/);
  assert.match(prefs, /promotions: read\('promotions'\)/, 'a stored choice is read back');
  const settings = read('buyer/src/BuyerSettings.tsx');
  assert.match(settings, /toggle\('promotions', 'Promotional notifications'/);
  assert.doesNotMatch(settings, /label="Promotional notifications" soon/, 'no longer marked as coming soon');
});

test('buyer: the switch reaches the server and the phone registers for push when either property alert is on', () => {
  assert.match(read('buyer/src/ListingAlertsBridge.tsx'), /promotions: prefs\.promotions/);
  const push = read('buyer/src/NativePropertyPush.native.tsx');
  assert.match(push, /prefs\.listings \|\| prefs\.promotions/);
  assert.match(push, /\[token, ready, prefs\.listings, prefs\.promotions,[^\]]* refreshEnquiries\]/, 'turning the switch on registers straight away');
});

test('buyer: promotional alerts show in the inbox, open the property and follow the switch', () => {
  const notices = read('buyer/src/notifications.ts');
  assert.match(notices, /n\.kind === 'promotions'[^?]*\? n\.kind : 'listings'/);
  assert.match(notices, /\.filter\(n => prefs\[n\.kind\]\)/, 'a switched-off kind is hidden');
  const screen = read('buyer/src/app/(tabs)/notifications.tsx');
  assert.match(screen, /\['listings', 'promotions', 'savedSearches', 'priceDrops', 'visits'\][^?]*\? router\.push\(\{ pathname: '\/property\/\[id\]'/);
  assert.match(read('buyer/src/api.ts'), /kind\?: 'listings' \| 'promotions'/);
});

test('buyer: the new caption is translated into Hindi and Telugu', () => {
  for (const lang of ['hi', 'te']) assert.match(read(`buyer/src/i18n/${lang}.ts`), /"Every new property listed on the app, wherever it is": "[^"]+"/, lang);
});

test('seller: Property views and Property saves switches, on by default, filter the notices', () => {
  const prefs = read('seller/lib/seller-preferences.ts');
  assert.match(prefs, /defaultSellerPrefs: SellerPrefs = \{[^}]*views: true, saves: true \}/);
  assert.match(prefs, /views: typeof stored\.views === 'boolean'/);
  assert.match(prefs, /saves: typeof stored\.saves === 'boolean'/);
  const settings = read('seller/app/seller-settings.tsx');
  assert.match(settings, /toggle\('views', 'Property views'/);
  assert.match(settings, /toggle\('saves', 'Property saves'/);
  assert.match(settings, /a\.kind === 'save' \? p\.prefs\.prefs\.saves : p\.prefs\.prefs\.views/);
  assert.match(settings, /'A buyer saved your property'/);
  assert.match(settings, /'A buyer opened your property'/);
  assert.match(settings, /p\.onOpenProperty\(n\.propertyId\)/, 'a notice opens its property');
});

test('seller: Studio shows the bell dot, pop-ups and save counts for buyer activity', () => {
  const studio = read('seller/app/studio.tsx');
  assert.match(studio, /unreadActivity>0/, 'the bell shows a dot for unseen activity');
  assert.match(studio, /function openNotices\(\)\{[^}]*setNoticeAsk\(n=>n\+1\);nav\('Settings'\)\}/, 'the notifications open');
  assert.match(studio, /className="[^"]*notification[^"]*"[^>]*onClick=\{\(\)=>\{openNotices\(\)\}\}/, 'the bell opens them');
  assert.match(studio, /onNoticesClosed=\{\(\)=>\{if\(noticeFrom\.current\)nav\(noticeFrom\.current\)/, 'closing them goes back to the page they were opened from');
  assert.match(studio, /'A buyer saved '\+name\(saves\[0\]\)/);
  assert.match(studio, /new Notification\('Seller Studio'/, 'device alerts when Seller Studio is in the background');
  assert.match(read('seller/app/ui.tsx'), /stats\.saves===1\?'save':'saves'/);
});

test('buyer: the welcome message carries the joining date, never a fixed one', () => {
  const notices = read('buyer/src/notifications.ts');
  assert.match(notices, /id: 'welcome'[^}]*at: joined/);
  assert.doesNotMatch(notices, /at: '\d{4}-/);
  assert.match(read('buyer/src/state.tsx'), /setJoined\(alerts\.joined/);
});

test('notices are grouped by calendar day, and one without a date shows no time', async () => {
  const { groupByDay, noticeDay, noticeTime } = await import('../shared/notice-days.ts');
  const now = new Date(2026, 0, 1, 0, 30).getTime(), at = (...date) => new Date(...date).toISOString();
  assert.equal(noticeDay(at(2026, 0, 1, 0, 1), now), 'Today');
  assert.equal(noticeDay(at(2025, 11, 31, 23, 59), now), 'Yesterday');
  assert.equal(noticeDay(at(2025, 11, 30, 23, 59), now), 'Earlier');
  assert.equal(noticeTime('', now, 'en-IN'), '');
  assert.deepEqual(groupByDay([{ at: at(2026, 0, 1, 0, 1) }, { at: '' }], now).map(g => g.day), ['Today', 'Earlier']);
});
