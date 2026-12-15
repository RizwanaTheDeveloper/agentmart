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
