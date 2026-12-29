// Browser tests of the buyer app: every page needs a signed-in account, so the account and listings servers are replaced by made-up
// answers in the test browser only, and the sign-in form is filled in. Public map services are left alone.
const user = { id: 'test-buyer', name: 'Test Buyer', email: 'buyer@example.invalid', phone: null, role: 'BUYER' };

module.exports = async function signIn(page, base, { listings = [] } = {}) {
  const headers = { 'Access-Control-Allow-Origin': base, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'content-type,authorization,x-auth-client', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE' };
  await page.route(url => /\/api\/(v1|buyer|workspace)\b/.test(url.pathname), route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const answer = /auth\/(login|refresh)$/.test(path) ? { accessToken: 'a.b.c', refreshToken: 'test', expiresAt: Date.now() + 3600000, user }
      : /auth\/account$/.test(path) ? { token: 'test', user, expires: Date.now() + 3600000 }
      : { user, listings, nextOffset: null, enquiries: [], alerts: [], visits: [], plans: [], searches: [], entries: [], translations: {}, saved: [], compared: [], drafts: [], version: 0, balance: 0 };
    return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(answer) });
  });
  await page.addInitScript(() => { try { localStorage.setItem('agentmart-app-preferences-v1', JSON.stringify({ language: 'en', theme: 'light', distance: 'km', currency: 'INR' })); } catch { /* The map frames have no storage. */ } });
  await page.goto(`${base}/login?workspace=buyer&mode=login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByLabel('Email or mobile number').fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByText('Sign In', { exact: true }).last().click();
  await page.waitForURL(/discover|home|\/$/, { timeout: 30000 });
};
// Opens another page without reloading: the web preview keeps the sign-in only until the page is loaded again.
module.exports.openPage = (page, path) => page.evaluate(to => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, path);
