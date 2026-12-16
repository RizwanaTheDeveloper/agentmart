// Property calculators: plain arithmetic with no screens, network or storage, so every rule here can be tested on its own.
//
// Conventions
// - Amounts are rupees (INR). Money results are rounded to whole paise (2 decimals) with round-half-up on the absolute value,
//   and totals are added from already-rounded lines, so the lines always add up to the total shown.
// - Areas and rates are never rounded between steps; only the displayed result is rounded.
// - Largest accepted value: 1,000,000,000,000 (10^12) for any amount or area. Loan tenure: 1 to 720 months. Interest: 0 to 100 % a year.
// - Nothing here reads or changes a property listing.

export const MAX_VALUE = 1e12, MAX_MONTHS = 720, MAX_RATE = 100;

export type Parsed = { value: number } | { empty: true } | { error: string };

// Reads text typed by a person: commas and spaces are allowed ("12,50,000"), signs, exponents and letters are not.
export function parseNumber(text: string): Parsed {
  const cleaned = String(text ?? '').replace(/[,\s]/g, '');
  if (cleaned === '') return { empty: true };
  if (/^-/.test(cleaned)) return { error: 'Enter zero or a positive number.' };
  if (!/^(\d+\.?\d*|\.\d+)$/.test(cleaned)) return { error: 'Enter a valid number.' };
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value > MAX_VALUE) return { error: 'This number is too large.' };
  return { value };
}

export const roundMoney = (value: number) => Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100 + 0;
const isAmount = (value: number) => Number.isFinite(value) && value >= 0 && value <= MAX_VALUE;

// ---------------------------------------------------------------------------------------------------------------------
// Land area. Square metres are the common unit. Constants are the exact international definitions.
// Regional units (cent, gunta, gaj, ...) are deliberately not included: their size differs between regions and has not been verified.
export type AreaUnitId = 'sqft' | 'sqyd' | 'sqm' | 'acre' | 'hectare';
export const areaUnits: { id: AreaUnitId; label: string; short: string; squareMetres: number }[] = [
  { id: 'sqft', label: 'Square feet', short: 'sq ft', squareMetres: 0.09290304 },
  { id: 'sqyd', label: 'Square yards', short: 'sq yd', squareMetres: 0.83612736 },
  { id: 'sqm', label: 'Square metres', short: 'sq m', squareMetres: 1 },
  { id: 'acre', label: 'Acres', short: 'acre', squareMetres: 4046.8564224 },
  { id: 'hectare', label: 'Hectares', short: 'hectare', squareMetres: 10000 },
];
const unitOf = (id: AreaUnitId) => { const unit = areaUnits.find(item => item.id === id); if (!unit) throw Error(`Unknown area unit ${id}`); return unit; };

export function convertArea(value: number, from: AreaUnitId, to: AreaUnitId): number {
  return (value * unitOf(from).squareMetres) / unitOf(to).squareMetres;
}

// Maps the unit text on a listing ("sq ft", "sq yd", "acre" ...) to a supported unit, or null when it is not one of them (e.g. "cent").
export function areaUnitFromListing(text: string | undefined): AreaUnitId | null {
  const unit = String(text ?? '').trim().toLowerCase();
  if (/^(sq\.? ?ft|sqft|square f(ee|oo)t|sft)$/.test(unit)) return 'sqft';
  if (/^(sq\.? ?yd|sqyd|square yards?|sq\.? ?yards?)$/.test(unit)) return 'sqyd';
  if (/^(sq\.? ?m|sqm|m2|m²|square met(re|er)s?)$/.test(unit)) return 'sqm';
  if (/^acres?$/.test(unit)) return 'acre';
  if (/^hectares?$/.test(unit)) return 'hectare';
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Property price from area and a rate, or the rate from a total price. The rate's unit may differ from the area's unit:
// the area is converted into the rate's unit first.
export type PriceResult = { total: number; rate: number; areaInRateUnit: number } | { error: string };

export function totalFromRate(area: number, areaUnit: AreaUnitId, rate: number, rateUnit: AreaUnitId): PriceResult {
  if (!isAmount(area) || !isAmount(rate)) return { error: 'Enter a valid area and rate.' };
  const areaInRateUnit = convertArea(area, areaUnit, rateUnit);
  return { total: roundMoney(areaInRateUnit * rate), rate, areaInRateUnit };
}

export function rateFromTotal(total: number, area: number, areaUnit: AreaUnitId, rateUnit: AreaUnitId): PriceResult {
  if (!isAmount(total) || !isAmount(area)) return { error: 'Enter a valid total price and area.' };
  if (area === 0) return { error: 'Area must be greater than zero.' };
  const areaInRateUnit = convertArea(area, areaUnit, rateUnit);
  return { total, rate: roundMoney(total / areaInRateUnit), areaInRateUnit };
}

// ---------------------------------------------------------------------------------------------------------------------
// Loan EMI. EMI = P·r / (1 − (1+r)^−n) with r = annual % / 1200 and n monthly instalments; EMI = P / n when r = 0.
// It is evaluated as P·r / −expm1(−n·log1p(r)), which stays accurate when r is tiny (where (1+r)^n − 1 would lose digits).
// The EMI is rounded to paise. Interest each month is rounded to paise, and the last instalment is adjusted so the balance ends at exactly 0.
export type Installment = { month: number; payment: number; interest: number; principal: number; balance: number };
export type EmiResult = { principal: number; months: number; annualRatePct: number; emi: number; finalPayment: number; totalInterest: number; totalRepayment: number; schedule: Installment[]; noLoan: boolean } | { error: string };

export function computeEmi(principal: number, annualRatePct: number, months: number): EmiResult {
  if (!isAmount(principal)) return { error: 'Enter a valid loan amount.' };
  if (!Number.isFinite(annualRatePct) || annualRatePct < 0 || annualRatePct > MAX_RATE) return { error: `Interest rate must be between 0 and ${MAX_RATE} % a year.` };
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) return { error: `Tenure must be a whole number of months from 1 to ${MAX_MONTHS}.` };
  if (principal === 0) return { principal, months, annualRatePct, emi: 0, finalPayment: 0, totalInterest: 0, totalRepayment: 0, schedule: [], noLoan: true };
  const r = annualRatePct / 1200;
  const exact = r === 0 ? principal / months : (principal * r) / -Math.expm1(-months * Math.log1p(r));
  const emi = roundMoney(exact);
  const schedule: Installment[] = [];
  let balance = principal, repaid = 0;
  for (let month = 1; month <= months; month++) {
    const interest = roundMoney(balance * r);
    const owed = roundMoney(balance + interest);
    const payment = month === months ? owed : Math.min(emi, owed);
    const principalPart = roundMoney(payment - interest);
    balance = roundMoney(balance - principalPart);
    repaid = roundMoney(repaid + payment);
    schedule.push({ month, payment, interest, principal: principalPart, balance });
  }
  return { principal, months, annualRatePct, emi, finalPayment: schedule[schedule.length - 1].payment, totalInterest: roundMoney(repaid - principal), totalRepayment: repaid, schedule, noLoan: false };
}

// Property price minus down payment. Give the down payment as an amount or as a percentage of the price.
export type DownPayment = { price: number; downAmount: number; downPercent: number; loan: number } | { error: string };
export function splitDownPayment(price: number, down: { amount: number } | { percent: number }): DownPayment {
  if (!isAmount(price)) return { error: 'Enter a valid property price.' };
  const amount = 'amount' in down ? down.amount : roundMoney((price * down.percent) / 100);
  if (!isAmount(amount) || ('percent' in down && (!Number.isFinite(down.percent) || down.percent < 0))) return { error: 'Enter a valid down payment.' };
  if (amount > price) return { error: 'The down payment cannot be more than the property price.' };
  return { price, downAmount: amount, downPercent: price === 0 ? 0 : (amount / price) * 100, loan: roundMoney(price - amount) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Total purchase cost. Every charge is entered by the person (nothing is assumed). A charge can be an amount or a percentage of an
// explicitly chosen base. A charge left blank is unknown, which is not the same as zero: the total is then marked partial.
export type Charge = { label: string; mode: 'amount' | 'percent'; value: number | null; base?: 'price' | 'loan' };
export type PurchaseLine = { label: string; amount: number | null; note: string };
export type PurchaseResult = { price: number; lines: PurchaseLine[]; additional: number; partial: boolean; totalCost: number; loan: number; loanEntered: boolean; ownFunds: number } | { error: string };

export function computePurchase(price: number, charges: Charge[], plannedLoan: number | null): PurchaseResult {
  if (!isAmount(price) || price === 0) return { error: 'Enter the property purchase price.' };
  if (plannedLoan !== null && !isAmount(plannedLoan)) return { error: 'Enter a valid planned loan amount.' };
  const lines: PurchaseLine[] = [];
  let additional = 0, partial = false;
  for (const charge of charges) {
    const label = charge.label.trim() || 'Other charge';
    if (charge.value === null) { partial = true; lines.push({ label, amount: null, note: 'Not entered yet' }); continue; }
    if (!Number.isFinite(charge.value) || charge.value < 0 || charge.value > MAX_VALUE) return { error: `Enter a valid value for "${label}".` };
    if (charge.mode === 'amount') { additional = roundMoney(additional + charge.value); lines.push({ label, amount: roundMoney(charge.value), note: 'User-entered estimate' }); continue; }
    const base = charge.base === 'loan' ? plannedLoan : price;
    if (base === null) { partial = true; lines.push({ label, amount: null, note: 'Needs the planned loan amount' }); continue; }
    const amount = roundMoney((base * charge.value) / 100);
    additional = roundMoney(additional + amount);
    lines.push({ label, amount, note: `${charge.value}% of the ${charge.base === 'loan' ? 'planned loan' : 'property price'} (user-entered estimate)` });
  }
  const totalCost = roundMoney(price + additional), loan = plannedLoan ?? 0;
  if (loan > totalCost) return { error: 'The planned loan cannot be more than the total purchase cost.' };
  return { price, lines, additional, partial, totalCost, loan, loanEntered: plannedLoan !== null, ownFunds: roundMoney(totalCost - loan) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Rental yield. The denominator is the property cost plus any additional acquisition costs. Excludes loan interest, income tax and appreciation.
export type YieldResult = { totalAcquisition: number; potentialRent: number; collectedRent: number; operating: number; netIncome: number; grossYieldPct: number; netYieldPct: number } | { error: string };

export function computeYield(input: { acquisition: number; additional: number; monthlyRent: number; vacantMonths: number; operating: number }): YieldResult {
  const { acquisition, additional, monthlyRent, vacantMonths, operating } = input;
  if (![acquisition, additional, monthlyRent, operating].every(isAmount)) return { error: 'Enter valid, non-negative amounts.' };
  if (!Number.isFinite(vacantMonths) || vacantMonths < 0 || vacantMonths > 12) return { error: 'Vacant months must be between 0 and 12.' };
  const totalAcquisition = roundMoney(acquisition + additional);
  if (!(totalAcquisition > 0)) return { error: 'The acquisition cost must be greater than zero.' };
  const potentialRent = roundMoney(monthlyRent * 12), collectedRent = roundMoney(monthlyRent * (12 - vacantMonths));
  const netIncome = roundMoney(collectedRent - operating);
  return { totalAcquisition, potentialRent, collectedRent, operating: roundMoney(operating), netIncome, grossYieldPct: (potentialRent / totalAcquisition) * 100, netYieldPct: (netIncome / totalAcquisition) * 100 };
}

// ---------------------------------------------------------------------------------------------------------------------
// Display helpers. Indian digit grouping for rupees (12,50,000); always say which currency or unit a figure is in.
export const formatNumber = (value: number, maxDecimals = 2) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: maxDecimals }).format(value);
export const formatInr = (value: number) => `₹${new Intl.NumberFormat('en-IN', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value)}`;
export const formatPercent = (value: number) => `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value)}%`;

// ---------------------------------------------------------------------------------------------------------------------
// Selling cost (seller side). Every cost is typed in; nothing is assumed. A cost is an amount, or a percentage of the sale price.
// A blank cost is unknown (the total is then partial), not zero. Net proceeds = sale price − selling costs; if a loan is still outstanding
// it is shown separately and subtracted to give the cash in hand (which can be negative: a shortfall).
export type SellingCharge = { label: string; mode: 'amount' | 'percent'; value: number | null };
export type SellingResult = { price: number; lines: PurchaseLine[]; costs: number; partial: boolean; netProceeds: number; loan: number; loanEntered: boolean; cashInHand: number } | { error: string };

export function computeSelling(price: number, charges: SellingCharge[], outstandingLoan: number | null): SellingResult {
  if (!isAmount(price) || price === 0) return { error: 'Enter the expected sale price.' };
  if (outstandingLoan !== null && !isAmount(outstandingLoan)) return { error: 'Enter a valid outstanding loan amount.' };
  const lines: PurchaseLine[] = [];
  let costs = 0, partial = false;
  for (const charge of charges) {
    const label = charge.label.trim() || 'Other cost';
    if (charge.value === null) { partial = true; lines.push({ label, amount: null, note: 'Not entered yet' }); continue; }
    if (!Number.isFinite(charge.value) || charge.value < 0 || charge.value > MAX_VALUE) return { error: `Enter a valid value for "${label}".` };
    const amount = charge.mode === 'amount' ? roundMoney(charge.value) : roundMoney((price * charge.value) / 100);
    costs = roundMoney(costs + amount);
    lines.push({ label, amount, note: charge.mode === 'amount' ? 'User-entered estimate' : `${charge.value}% of the sale price (user-entered estimate)` });
  }
  const netProceeds = roundMoney(price - costs), loan = outstandingLoan ?? 0;
  return { price, lines, costs, partial, netProceeds, loan, loanEntered: outstandingLoan !== null, cashInHand: roundMoney(netProceeds - loan) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Profit or loss on a sale. Invested = purchase price + purchase costs + improvement and holding costs.
// Net sale = selling price − selling costs. Profit = net sale − invested (negative is a loss). Return % (ROI) = profit ÷ invested.
// With the years held, the yearly (compound) return is also given: (net sale ÷ invested)^(1/years) − 1. It is not given for a total loss.
// Excludes income tax and capital-gains tax.
export type ProfitResult = { invested: number; netSale: number; profit: number; returnPct: number; years: number | null; annualPct: number | null } | { error: string };

export function computeProfit(input: { purchasePrice: number; purchaseCosts: number; improvements: number; sellingPrice: number; sellingCosts: number; years: number | null }): ProfitResult {
  const { purchasePrice, purchaseCosts, improvements, sellingPrice, sellingCosts, years } = input;
  if (![purchasePrice, purchaseCosts, improvements, sellingPrice, sellingCosts].every(isAmount)) return { error: 'Enter valid, non-negative amounts.' };
  if (years !== null && (!Number.isFinite(years) || years <= 0 || years > 100)) return { error: 'Years held must be more than 0 and at most 100.' };
  const invested = roundMoney(purchasePrice + purchaseCosts + improvements);
  if (!(invested > 0)) return { error: 'The purchase cost must be greater than zero.' };
  const netSale = roundMoney(sellingPrice - sellingCosts), profit = roundMoney(netSale - invested);
  const annualPct = years !== null && netSale > 0 ? (Math.pow(netSale / invested, 1 / years) - 1) * 100 : null;
  return { invested, netSale, profit, returnPct: (profit / invested) * 100, years, annualPct };
}

// ---------------------------------------------------------------------------------------------------------------------
// Agent commission: commission = sale price × rate ÷ 100; what is left for the seller = sale price − commission.
// The rate is whatever was agreed (nothing is assumed). Taxes on the commission are not included.
export type CommissionResult = { price: number; ratePct: number; commission: number; afterCommission: number } | { error: string };
export function computeCommission(price: number, ratePct: number): CommissionResult {
  if (!isAmount(price) || price === 0) return { error: 'Enter the sale price.' };
  if (!Number.isFinite(ratePct) || ratePct < 0 || ratePct > 100) return { error: 'The commission rate must be between 0 and 100 %.' };
  const commission = roundMoney((price * ratePct) / 100);
  return { price, ratePct, commission, afterCommission: roundMoney(price - commission) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Price appreciation. Past: from what it cost and what it is worth now, over the years held:
//   gain = value now − cost, appreciation % = gain ÷ cost, yearly (compound) % = (value now ÷ cost)^(1/years) − 1.
// Future: what a value would grow to at a growth rate the person types in: value × (1 + rate)^years.
// The growth rate is an assumption, not a forecast (the app's price prediction is a separate model).
export type AppreciationResult = { cost: number; value: number; gain: number; totalPct: number; years: number; annualPct: number | null } | { error: string };
export function computeAppreciation(cost: number, valueNow: number, years: number): AppreciationResult {
  if (!isAmount(cost) || cost === 0) return { error: 'Enter what the property cost.' };
  if (!isAmount(valueNow)) return { error: 'Enter the current value.' };
  if (!Number.isFinite(years) || years <= 0 || years > 100) return { error: 'Years must be more than 0 and at most 100.' };
  const gain = roundMoney(valueNow - cost);
  return { cost, value: valueNow, gain, totalPct: (gain / cost) * 100, years, annualPct: valueNow > 0 ? (Math.pow(valueNow / cost, 1 / years) - 1) * 100 : null };
}
export type FutureValueResult = { value: number; ratePct: number; years: number; future: number; gain: number } | { error: string };
export function computeFutureValue(value: number, ratePct: number, years: number): FutureValueResult {
  if (!isAmount(value) || value === 0) return { error: 'Enter the current value.' };
  if (!Number.isFinite(ratePct) || ratePct < -50 || ratePct > 100) return { error: 'The growth rate must be between −50 and 100 % a year.' };
  if (!Number.isFinite(years) || years <= 0 || years > 100) return { error: 'Years must be more than 0 and at most 100.' };
  const future = roundMoney(value * Math.pow(1 + ratePct / 100, years));
  if (!Number.isFinite(future) || future > MAX_VALUE * 1000) return { error: 'The result is too large to show.' };
  return { value, ratePct, years, future, gain: roundMoney(future - value) };
}
