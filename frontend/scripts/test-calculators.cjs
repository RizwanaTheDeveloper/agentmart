// Checks the property calculators (shared/calculators-math.ts). Run from frontend/: npm run test:calculators
// Expected values are worked out by hand, not copied from the code's output.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../shared/calculators-math.ts');
const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} is not close to ${expected}`);

test('parseNumber accepts typed numbers and rejects bad ones', async () => {
  const { parseNumber } = await load();
  assert.deepEqual(parseNumber('12,50,000'), { value: 1250000 });
  assert.deepEqual(parseNumber(' 7.5 '), { value: 7.5 });
  assert.deepEqual(parseNumber('.5'), { value: 0.5 });
  assert.deepEqual(parseNumber(''), { empty: true });
  for (const bad of ['abc', '1e5', '1.2.3', '--1', '+5', '5%']) assert.ok('error' in parseNumber(bad), bad);
  assert.ok('error' in parseNumber('-5'));
  assert.ok('error' in parseNumber('1000000000001'));
  assert.deepEqual(parseNumber('1000000000000'), { value: 1e12 });
});

test('zero-interest EMI: 120000 over 12 months is 10000 a month with no interest', async () => {
  const { computeEmi } = await load();
  const r = computeEmi(120000, 0, 12);
  assert.equal(r.emi, 10000); assert.equal(r.totalInterest, 0); assert.equal(r.totalRepayment, 120000);
  assert.equal(r.schedule.length, 12); assert.equal(r.schedule[11].balance, 0);
});

test('EMI with interest matches independently worked figures', async () => {
  const { computeEmi } = await load();
  // 1,000,000 at 12 % a year for 12 months: r = 0.01, EMI = 1,000,000 × 0.01 / (1 − 1.01^−12) = 88,848.79 (standard table value).
  const a = computeEmi(1000000, 12, 12);
  assert.equal(a.emi, 88848.79);
  assert.equal(a.schedule[11].balance, 0);
  near(a.totalRepayment, 88848.79 * 11 + a.finalPayment, 1e-12);
  assert.ok(Math.abs(a.finalPayment - 88848.79) < 0.2);
  // 5,000,000 at 8.5 % for 20 years (240 months): well-known EMI of about 43,391.16.
  const b = computeEmi(5000000, 8.5, 240);
  assert.ok(Math.abs(b.emi - 43391.16) < 0.01, String(b.emi));
  assert.equal(b.schedule.at(-1).balance, 0);
  near(b.totalInterest, b.totalRepayment - 5000000, 1e-12);
  // The first month's interest is balance × r.
  assert.equal(b.schedule[0].interest, Math.round((5000000 * 8.5 / 1200) * 100) / 100);
});

test('EMI stays accurate for very small rates and approaches P / n', async () => {
  const { computeEmi } = await load();
  const r = computeEmi(120000, 0.0000001, 12);
  assert.ok(Math.abs(r.emi - 10000) < 0.01, String(r.emi));
});

test('EMI schedule always reconciles to a zero balance', async () => {
  const { computeEmi } = await load();
  for (const [p, rate, n] of [[1234567.89, 7.35, 37], [99999.99, 14.99, 7], [1, 10, 3], [1e12, 20, 720], [50000, 0, 7]]) {
    const r = computeEmi(p, rate, n);
    assert.equal(r.schedule.length, n);
    assert.equal(r.schedule.at(-1).balance, 0, `${p} ${rate} ${n}`);
    const paid = r.schedule.reduce((sum, row) => sum + row.principal, 0);
    near(paid, p, 1e-9);
  }
});

test('EMI validation', async () => {
  const { computeEmi } = await load();
  assert.equal(computeEmi(0, 8, 12).noLoan, true);
  for (const args of [[-1, 8, 12], [1000, -1, 12], [1000, 101, 12], [1000, 8, 0], [1000, 8, 12.5], [1000, 8, 721], [NaN, 8, 12], [1000, NaN, 12], [2e12, 8, 12]]) assert.ok('error' in computeEmi(...args), args.join());
});

test('down payment splits price into loan and own money', async () => {
  const { splitDownPayment } = await load();
  const byAmount = splitDownPayment(5000000, { amount: 1000000 });
  assert.equal(byAmount.loan, 4000000); near(byAmount.downPercent, 20);
  const byPercent = splitDownPayment(5000000, { percent: 25 });
  assert.equal(byPercent.downAmount, 1250000); assert.equal(byPercent.loan, 3750000);
  assert.ok('error' in splitDownPayment(5000000, { amount: 5000001 }));
  assert.ok('error' in splitDownPayment(5000000, { percent: 101 }));
  assert.ok('error' in splitDownPayment(5000000, { percent: -1 }));
  assert.equal(splitDownPayment(0, { amount: 0 }).loan, 0);
});

test('area conversion constants', async () => {
  const { convertArea } = await load();
  near(convertArea(1, 'acre', 'sqft'), 43560);
  near(convertArea(1, 'sqyd', 'sqft'), 9);
  near(convertArea(1, 'hectare', 'sqm'), 10000);
  near(convertArea(1, 'sqft', 'sqm'), 0.09290304);
  near(convertArea(1, 'acre', 'sqm'), 4046.8564224);
  near(convertArea(1, 'hectare', 'acre'), 10000 / 4046.8564224);
  near(convertArea(2.5, 'sqm', 'sqm'), 2.5);
  near(convertArea(0, 'acre', 'sqft'), 0);
  near(convertArea(convertArea(123.456, 'sqyd', 'acre'), 'acre', 'sqyd'), 123.456);
});

test('listing units map only to verified units', async () => {
  const { areaUnitFromListing } = await load();
  assert.equal(areaUnitFromListing('sq ft'), 'sqft'); assert.equal(areaUnitFromListing('sq yd'), 'sqyd');
  assert.equal(areaUnitFromListing('Acres'), 'acre'); assert.equal(areaUnitFromListing('sq m'), 'sqm');
  assert.equal(areaUnitFromListing('cent'), null); assert.equal(areaUnitFromListing('gunta'), null); assert.equal(areaUnitFromListing(undefined), null);
});

test('property price: 1800 sq ft at INR 25000 per sq yd is INR 5,000,000', async () => {
  const { totalFromRate, rateFromTotal } = await load();
  const r = totalFromRate(1800, 'sqft', 25000, 'sqyd');
  near(r.areaInRateUnit, 200); assert.equal(r.total, 5000000);
  // The wrong shortcut (square feet × a square-yard rate) would give 45,000,000.
  assert.notEqual(r.total, 1800 * 25000);
  const back = rateFromTotal(5000000, 1800, 'sqft', 'sqyd');
  assert.equal(back.rate, 25000);
  assert.equal(rateFromTotal(5000000, 1800, 'sqft', 'sqft').rate, 2777.78);
  assert.ok('error' in rateFromTotal(5000000, 0, 'sqft', 'sqft'));
  assert.ok('error' in totalFromRate(-1, 'sqft', 10, 'sqft'));
  assert.equal(totalFromRate(0, 'sqft', 10, 'sqft').total, 0);
});

test('purchase cost: 5,000,000 + 300,000 charges with a 4,000,000 loan needs 1,300,000 of own funds', async () => {
  const { computePurchase } = await load();
  const r = computePurchase(5000000, [{ label: 'Stamp duty', mode: 'amount', value: 200000 }, { label: 'Registration', mode: 'amount', value: 60000 }, { label: 'Legal', mode: 'amount', value: 40000 }], 4000000);
  assert.equal(r.additional, 300000); assert.equal(r.totalCost, 5300000); assert.equal(r.ownFunds, 1300000); assert.equal(r.partial, false);
});

test('purchase cost: percentages need their base, unknown is not zero, loan cannot exceed cost', async () => {
  const { computePurchase } = await load();
  const pct = computePurchase(5000000, [{ label: 'Brokerage', mode: 'percent', value: 1, base: 'price' }, { label: 'Processing', mode: 'percent', value: 0.5, base: 'loan' }], 4000000);
  assert.equal(pct.additional, 50000 + 20000);
  const needsLoan = computePurchase(5000000, [{ label: 'Processing', mode: 'percent', value: 0.5, base: 'loan' }], null);
  assert.equal(needsLoan.partial, true); assert.equal(needsLoan.totalCost, 5000000); assert.equal(needsLoan.loanEntered, false); assert.equal(needsLoan.ownFunds, 5000000);
  const unknown = computePurchase(5000000, [{ label: 'Legal', mode: 'amount', value: null }, { label: 'Other', mode: 'amount', value: 0 }], null);
  assert.equal(unknown.partial, true); assert.equal(unknown.lines[0].amount, null); assert.equal(unknown.lines[1].amount, 0);
  assert.ok('error' in computePurchase(5000000, [], 6000000));
  assert.ok('error' in computePurchase(5000000, [{ label: 'x', mode: 'amount', value: -1 }], null));
  assert.ok('error' in computePurchase(0, [], null));
  assert.ok('error' in computePurchase(-5, [], null));
});

test('purchase cost totals do not drift with many small charges', async () => {
  const { computePurchase } = await load();
  const charges = Array.from({ length: 10 }, (_, i) => ({ label: `c${i}`, mode: 'amount', value: 0.1 }));
  assert.equal(computePurchase(100, charges, null).additional, 1);
});

test('rental yield: gross 6 %, net 5 %', async () => {
  const { computeYield } = await load();
  const r = computeYield({ acquisition: 5000000, additional: 0, monthlyRent: 25000, vacantMonths: 0, operating: 50000 });
  assert.equal(r.potentialRent, 300000); assert.equal(r.collectedRent, 300000); assert.equal(r.netIncome, 250000);
  near(r.grossYieldPct, 6); near(r.netYieldPct, 5);
});

test('rental yield: vacancy, extra costs, negative income and validation', async () => {
  const { computeYield } = await load();
  const v = computeYield({ acquisition: 4000000, additional: 1000000, monthlyRent: 25000, vacantMonths: 2, operating: 20000 });
  assert.equal(v.totalAcquisition, 5000000); assert.equal(v.collectedRent, 250000); assert.equal(v.netIncome, 230000); near(v.netYieldPct, 4.6);
  const loss = computeYield({ acquisition: 1000000, additional: 0, monthlyRent: 1000, vacantMonths: 0, operating: 50000 });
  assert.equal(loss.netIncome, -38000); assert.ok(loss.netYieldPct < 0);
  assert.ok('error' in computeYield({ acquisition: 0, additional: 0, monthlyRent: 1, vacantMonths: 0, operating: 0 }));
  assert.ok('error' in computeYield({ acquisition: 1, additional: 0, monthlyRent: 1, vacantMonths: 13, operating: 0 }));
  assert.ok('error' in computeYield({ acquisition: 1, additional: 0, monthlyRent: 1, vacantMonths: -1, operating: 0 }));
  assert.ok('error' in computeYield({ acquisition: 1, additional: 0, monthlyRent: -1, vacantMonths: 0, operating: 0 }));
  assert.equal(computeYield({ acquisition: 1000, additional: 0, monthlyRent: 0, vacantMonths: 12, operating: 0 }).netYieldPct, 0);
});

test('money rounding and display', async () => {
  const { roundMoney, formatInr, formatNumber, formatPercent } = await load();
  assert.equal(roundMoney(1.005), 1.01); assert.equal(roundMoney(-1.005), -1.01); assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(Object.is(roundMoney(-0.001), 0), true);
  assert.equal(formatInr(1250000), '₹12,50,000'); assert.equal(formatInr(1234.5), '₹1,234.50');
  assert.equal(formatNumber(43560), '43,560'); assert.equal(formatPercent(6), '6%'); assert.equal(formatPercent(4.6), '4.6%');
});

test('selling cost: net proceeds, percentages of the sale price, unknown costs, outstanding loan', async () => {
  const { computeSelling } = await load();
  const r = computeSelling(6250000, [{ label: 'Brokerage', mode: 'percent', value: 1 }, { label: 'Legal', mode: 'amount', value: 25000 }, { label: 'Other', mode: 'amount', value: 0 }], 1000000);
  assert.equal(r.lines[0].amount, 62500); assert.equal(r.costs, 87500); assert.equal(r.netProceeds, 6162500); assert.equal(r.cashInHand, 5162500); assert.equal(r.partial, false);
  const partial = computeSelling(1000000, [{ label: 'Legal', mode: 'amount', value: null }], null);
  assert.equal(partial.partial, true); assert.equal(partial.costs, 0); assert.equal(partial.netProceeds, 1000000); assert.equal(partial.loanEntered, false);
  assert.equal(computeSelling(1000000, [], 1200000).cashInHand, -200000);
  assert.ok('error' in computeSelling(0, [], null)); assert.ok('error' in computeSelling(-1, [], null));
  assert.ok('error' in computeSelling(1000, [{ label: 'x', mode: 'amount', value: -5 }], null));
  assert.ok('error' in computeSelling(1000, [], -1));
});

test('profit: bought at 5,000,000 plus 300,000 costs and 200,000 improvements, sold at 6,500,000 less 100,000', async () => {
  const { computeProfit } = await load();
  const r = computeProfit({ purchasePrice: 5000000, purchaseCosts: 300000, improvements: 200000, sellingPrice: 6500000, sellingCosts: 100000, years: null });
  assert.equal(r.invested, 5500000); assert.equal(r.netSale, 6400000); assert.equal(r.profit, 900000);
  near(r.returnPct, (900000 / 5500000) * 100); assert.equal(r.annualPct, null);
  near(computeProfit({ purchasePrice: 100, purchaseCosts: 0, improvements: 0, sellingPrice: 121, sellingCosts: 0, years: 2 }).annualPct, 10); // 100 -> 121 over 2 years is 10 % a year
  const loss = computeProfit({ purchasePrice: 1000000, purchaseCosts: 0, improvements: 0, sellingPrice: 800000, sellingCosts: 20000, years: 4 });
  assert.equal(loss.profit, -220000); assert.ok(loss.returnPct < 0); assert.ok(loss.annualPct < 0);
  assert.equal(computeProfit({ purchasePrice: 1000, purchaseCosts: 0, improvements: 0, sellingPrice: 0, sellingCosts: 0, years: 3 }).annualPct, null);
  for (const bad of [{ purchasePrice: 0 }, { purchasePrice: -1 }, { years: 0 }, { years: 101 }, { sellingCosts: -2 }]) assert.ok('error' in computeProfit({ purchasePrice: 1000, purchaseCosts: 0, improvements: 0, sellingPrice: 1000, sellingCosts: 0, years: null, ...bad }), JSON.stringify(bad));
});

test('commission: 2 % of 5,000,000 is 100,000 and the seller keeps 4,900,000', async () => {
  const { computeCommission } = await load();
  const r = computeCommission(5000000, 2);
  assert.equal(r.commission, 100000); assert.equal(r.afterCommission, 4900000);
  assert.equal(computeCommission(1234567, 1.5).commission, 18518.51);
  assert.equal(computeCommission(1000, 0).commission, 0); assert.equal(computeCommission(1000, 100).afterCommission, 0);
  for (const args of [[0, 1], [-5, 1], [1000, -1], [1000, 101], [1000, NaN], [2e12, 1]]) assert.ok('error' in computeCommission(...args), args.join());
});

test('price appreciation: 5,000,000 to 6,050,000 over 2 years is 21 % in total and 10 % a year', async () => {
  const { computeAppreciation, computeFutureValue } = await load();
  const r = computeAppreciation(5000000, 6050000, 2);
  assert.equal(r.gain, 1050000); near(r.totalPct, 21); near(r.annualPct, 10);
  const down = computeAppreciation(1000000, 900000, 1);
  assert.equal(down.gain, -100000); near(down.totalPct, -10); near(down.annualPct, -10);
  assert.equal(computeAppreciation(1000, 0, 3).annualPct, null);
  for (const args of [[0, 1, 1], [-1, 1, 1], [1000, -1, 1], [1000, 1000, 0], [1000, 1000, 101]]) assert.ok('error' in computeAppreciation(...args), args.join());
  // Future value at an assumed rate: 1,000,000 at 10 % for 2 years is 1,210,000.
  const f = computeFutureValue(1000000, 10, 2);
  assert.equal(f.future, 1210000); assert.equal(f.gain, 210000);
  assert.equal(computeFutureValue(1000000, 0, 5).future, 1000000);
  assert.equal(computeFutureValue(1000000, -10, 1).future, 900000);
  for (const args of [[0, 5, 1], [1000, 101, 1], [1000, -51, 1], [1000, 5, 0], [1000, 5, 101], [1e12, 100, 100]]) assert.ok('error' in computeFutureValue(...args), args.join());
});
