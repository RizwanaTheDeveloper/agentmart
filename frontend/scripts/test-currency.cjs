// Checks the currency arithmetic (buyer/src/currency-math.ts). Run from frontend/: npm run test:currency
// The rates below are SYNTHETIC FIXTURES chosen to make the sums easy to check by hand. They are not market rates.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../buyer/src/currency-math.ts');
const fixture = (extra = {}) => ({ rates: { INR: 1, USD: 0.0125, EUR: 0.01, JPY: 2, AED: 0.05 }, updated: Date.UTC(2026, 0, 1), ...extra });

test('the converter offers exactly these 19 currencies', async () => {
  const { currencies } = await load();
  assert.equal(currencies.length, 19);
  assert.deepEqual(currencies.map(c => c.code), ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'SGD', 'MYR', 'AUD', 'NZD', 'CAD', 'CHF', 'JPY', 'CNY', 'THB']);
  assert.equal(new Set(currencies.map(c => c.code)).size, 19);
});

test('convert uses the rupee as the base in both directions', async () => {
  const { convert } = await load();
  assert.equal(convert(80000, 'INR', 'USD', fixture()), 1000);
  assert.equal(convert(1000, 'USD', 'INR', fixture()), 80000);
  assert.equal(convert(1000, 'USD', 'EUR', fixture()), 800);
  assert.equal(convert(0, 'INR', 'USD', fixture()), 0);
  assert.equal(convert(1.5, 'INR', 'JPY', fixture()), 3);
});

test('same-currency conversion needs no rates at all', async () => {
  const { convert } = await load();
  assert.equal(convert(123.45, 'USD', 'USD', { rates: {}, updated: 0 }), 123.45);
});

test('missing rates, bad amounts and unknown currencies give no value, not a fake one', async () => {
  const { convert } = await load();
  assert.equal(convert(100, 'INR', 'GBP', fixture()), null);
  assert.equal(convert(100, 'INR', 'USD', { rates: {}, updated: 0 }), null);
  assert.equal(convert(-1, 'INR', 'USD', fixture()), null);
  assert.equal(convert(NaN, 'INR', 'USD', fixture()), null);
  assert.equal(convert(Infinity, 'INR', 'USD', fixture()), null);
});

test('rate status tells fresh, cached and stale apart', async () => {
  const { rateStatus } = await load();
  const t0 = Date.UTC(2026, 0, 1);
  assert.equal(rateStatus(fixture({ updated: t0 }), t0 + 5 * 3600e3), 'fresh');
  assert.equal(rateStatus(fixture({ updated: t0, fromCache: true }), t0 + 5 * 3600e3), 'cached');
  assert.equal(rateStatus(fixture({ updated: t0, fromCache: true }), t0 + 24 * 3600e3 - 1), 'cached');
  assert.equal(rateStatus(fixture({ updated: t0, fromCache: true }), t0 + 24 * 3600e3), 'stale');
  assert.equal(rateStatus(fixture({ updated: t0, fromCache: true }), t0 + 10 * 24 * 3600e3), 'stale');
});

test('prices in the chosen currency, with rupee fallback when the rate is unknown', async () => {
  const { formatMoney } = await load();
  assert.equal(formatMoney(7500000, 'INR', null), '₹75L');
  assert.equal(formatMoney(25000000, 'INR', null), '₹2.5Cr');
  assert.equal(formatMoney(9500, 'INR', null), '₹9,500');
  assert.equal(formatMoney(8000000, 'USD', fixture()), '$100K');
  assert.equal(formatMoney(800000000, 'USD', fixture()), '$10M');
  assert.equal(formatMoney(24000, 'USD', fixture()), '$300');
  assert.equal(formatMoney(8000000, 'USD', null), '₹80L');
  assert.equal(formatMoney(8000000, 'GBP', fixture()), '₹80L');
  assert.equal(formatMoney(80000000000, 'USD', fixture()), '$1B');
  assert.equal(formatMoney(80, 'USD', fixture()), '$1');
  assert.equal(formatMoney(8000000, 'EUR', fixture()), '€80K');
  assert.equal(formatMoney(8000000, 'JPY', fixture()), '¥16M');
  assert.equal(formatMoney(8000000, 'AED', fixture()), 'AED 400K');
});
