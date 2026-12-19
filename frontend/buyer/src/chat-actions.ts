// Airaa's property actions: a risk check, the area rate and saving, for one listing. They run in the app with the same
// government-record calls as the property page (register.ts), so every answer is cached on the server and paid lookups are shared.
// Nothing here says a property is safe: each point says what was checked, and the report ends with what to confirm in person.
import type { BuyerListing } from './data/listings';
import { t } from './i18n';
import { registerEnabled, registerLand, registerRates, registerRera, registerRestricted } from './register';

// "Is this safe?", "save it", "rate here" are understood the same way in Seller Studio (shared/chat-intent.ts).
export { chatAction, type ChatAction } from '../../shared/chat-intent';
export type CheckPoint = { level: 'ok' | 'warn' | 'info'; text: string };

const money = (value: number) => value >= 1e7 ? `₹${+(value / 1e7).toFixed(2)} Cr` : value >= 1e5 ? `₹${+(value / 1e5).toFixed(2)} L` : `₹${Math.round(value).toLocaleString('en-IN')}`;
const message = (error: unknown) => error instanceof Error ? error.message : '';

// Each check stands alone: one that fails is reported as not checked, and the others still answer.
export async function riskCheck(p: BuyerListing, token?: string): Promise<CheckPoint[]> {
  const points: CheckPoint[] = [];
  const reraNo = String(p.insights?.rera ?? '').trim(), survey = String(p.survey ?? '').trim();
  const on = await registerEnabled();
  if (!on) return [{ level: 'info', text: t('Government record checks are not available right now. Check the RERA registration, the EC and the original documents yourself.') }];

  if (reraNo) {
    try {
      const rera = await registerRera(p.id);
      points.push(rera.project
        ? { level: 'ok', text: t('RERA {number} is registered{name}{status}.', { number: rera.regNo, name: rera.project.name ? ` (${rera.project.name})` : '', status: rera.project.status ? `, status: ${rera.project.status}` : '' }) }
        : { level: 'warn', text: t('RERA {number} was not found in the {state} RERA register. Ask the seller for the registration certificate.', { number: rera.regNo, state: rera.state }) });
    } catch (error) { points.push({ level: 'info', text: t('The RERA registration could not be checked: {reason}', { reason: message(error) }) }); }
  } else if (p.type === 'Apartment' || p.type === 'Plot') {
    points.push({ level: 'info', text: t('The seller has not given a RERA number. New apartments and layout plots usually need one, so ask for it.') });
  }

  if (/\d/.test(survey)) {
    try {
      const restricted = await registerRestricted(p.id);
      if (restricted.entries.length) points.push({ level: 'warn', text: t('Survey no. {survey} matches a government restricted list. Do not pay anything until the sub-registrar office confirms it can be sold.', { survey }) });
      else if (restricted.village) points.push({ level: 'ok', text: t('Survey no. {survey} is not on the restricted land list for {village}.', { survey, village: restricted.village }) });
      else points.push({ level: 'info', text: t("The listing's village could not be matched, so the restricted land list was not checked.") });
    } catch (error) { points.push({ level: 'info', text: t('The restricted land list could not be checked: {reason}', { reason: message(error) }) }); }

    if (token) {
      try {
        const land = await registerLand(p.id, token), record = land.record;
        // Owner names are personal data, so the chat only counts what the land record holds.
        if (!record) points.push({ level: 'info', text: t('No land record was found for survey no. {survey} in {village}.', { survey, village: land.village }) });
        else {
          points.push(record.courtCases.length
            ? { level: 'warn', text: t('{count} court case(s) are linked to this survey number. Open the property page to read them.', { count: record.courtCases.length }) }
            : { level: 'ok', text: t('No court cases are linked to this survey number in the land record.') });
          points.push(record.charges.length
            ? { level: 'warn', text: t('{count} loan(s) or charge(s) are recorded on this land. Make sure they are cleared before you buy.', { count: record.charges.length }) }
            : { level: 'ok', text: t('No loans or charges are recorded on this land.') });
        }
      } catch (error) { points.push({ level: 'info', text: t('The land record could not be checked: {reason}', { reason: message(error) }) }); }
    } else points.push({ level: 'info', text: t('Sign in to also check the land record for court cases and loans.') });
  } else {
    points.push({ level: 'warn', text: t('The seller has not given a survey number, so the land record could not be checked. Ask for it before you go further.') });
  }

  points.push({ level: 'info', text: t('These are government records, not proof of title. Get the EC, check the original documents and visit the property before you pay or sign.') });
  return points;
}

// The government land rate for the listing's village (or district), next to the listing's own price.
export async function areaRates(p: BuyerListing): Promise<string> {
  const own = p.area > 0 ? t('This listing asks {price}, about {rate} per {unit}.', { price: money(p.price), rate: money(p.price / p.area), unit: p.unit }) : t('This listing asks {price}.', { price: money(p.price) });
  if (!(await registerEnabled())) return own;
  try {
    const rates = await registerRates(p.id);
    const list = rates.rates.filter(r => r.rate || r.median).slice(0, 3);
    if (!list.length) return `${own}\n\n${t('No government land rate was found for this area.')}`;
    const lines = list.map(r => `• ${[r.use, r.zone || r.locality].filter(Boolean).join(' · ')}: ${money(r.rate || r.median!)}${r.per ? ` / ${r.per}` : ''}${r.year ? ` (${r.year})` : ''}`);
    return `${own}\n\n${t('Government land rate in {place}:', { place: rates.place || p.city })}\n${lines.join('\n')}\n\n${t('The government rate is the minimum for stamp duty. Market prices are usually higher.')}`;
  } catch (error) { return `${own}\n\n${t('The government land rate could not be loaded: {reason}', { reason: message(error) })}`; }
}
