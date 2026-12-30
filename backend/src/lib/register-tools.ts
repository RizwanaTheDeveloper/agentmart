// Runs any tool of frontend/shared/register-tools.ts against India Property Register for a signed-in buyer or seller.
// Places are asked by name and turned into codes here (from kept lists, so this rarely costs a call). Each answer is kept for the
// tool's number of days, so a repeated question is free. Before an answer is shown or kept, people's names, contact details and
// free text that quotes them are removed: the apps never show or store who owns, sold, bought, applied or was a party.
import { registerTool, type RegisterTool, type ToolParam } from '../../../frontend/shared/register-tools';
import { iprDistricts, iprPickDistrict, iprStateCode, iprStateNames, iprVillages } from './property-register';
import { legalList, legalText, type registerCache } from './legal-check';
import { pickCity } from './record-lookup';

type Json = Record<string, unknown>;
const toolDay = 86400000;
export const toolSource = 'India Property Register (indiapropertyregister.com)';

// Keys that hold a person, a contact detail or text quoting people. A whole value under such a key is dropped.
const toolPersonKey = /(^|_)(owners?|holders?|part(y|ies)|first_party|second_party|petitioners?|respondents?|appellants?|complainants?|opposite_part(y|ies)|allottees?|applicants?|taxpayers?|assessees?|executants?|claimants?|sellers?|buyers?|purchasers?|vendors?|vendees?|transferors?|transferees?|lessors?|lessees?|mortgagors?|borrowers?|guarantors?|contacts?|phones?|mobiles?|emails?|e_mail|relations?|relatives?|father|fathers_name|husband|guardian|occupants?|advocates?|lawyers?|pattadars?|khatedars?|raiyats?|tenants?|cultivators?|enjoyers?|names?_of|person|persons|people|signatory|witness(es)?|order_text|ocr_text|full_text|page_text|text|pages|proceedings|hearings|order_sheets|aadhaar|pan|voter)(_|$)/;
// Values that name a person even under an innocent key: "S/o", "W/o", "D/o", "C/o", or an Indian mobile number or email.
const toolPersonValue = /\b[SDWC]\s?\/\s?[Oo]\b|\b(son|wife|daughter|husband) of\b|[\w.+-]+@[\w-]+\.[\w.]+|(?<!\d)(\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\d)/i;
const toolIdKey = /(^|_)(id|ipr_id|slug|code|api|reg_no|request_id|case_no|doc_no)$/;
const toolIdValue = /^[A-Za-z0-9][A-Za-z0-9_.:\/%?=&-]{0,160}$/;
const toolPlainKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// Lists of restricted, notified or assigned land, and village house registers, name the holder in each entry's "name", so there it is dropped too.
const toolHolderList = /(^|_)(restricted|notified|prohibited|assigned|endowment|wakf|ceiling|layers?|houses?)(_|$)/;

export function toolRedact(value: unknown, depth = 0, list = ''): unknown {
  if (depth > 12) return undefined;
  if (typeof value === 'string') return toolPersonValue.test(value) ? '[hidden]' : value.slice(0, 4000);
  if (Array.isArray(value)) return value.slice(0, 5000).map(x => toolRedact(x, depth + 1, list));
  if (!value || typeof value !== 'object') return value;
  const out: Json = {};
  for (const [k, v] of Object.entries(value as Json)) {
    const key = toolPlainKey(k);
    // "name" alone is a person only inside a person-like object, which is dropped whole above; place and project names stay.
    if (toolPersonKey.test(key) && !/^(owner_type|party_count|holders_count|ownership)$/.test(key)) continue;
    if (key === 'name' && toolHolderList.test(list)) continue;
    // Record ids and codes are kept as they are: a plot id such as P7688070595FA2E33 holds ten digits that look like a mobile number.
    if (typeof v === 'string' && toolIdKey.test(key) && toolIdValue.test(v)) { out[k] = v; continue; }
    out[k] = toolRedact(v, depth + 1, toolHolderList.test(key) ? key : list);
  }
  return out;
}

// Choices when a place name matches several places, or none.
export type ToolChoices = { param: string; label: string; options: { value: string; label: string }[] };
export type ToolAnswer = { tool: string; data?: unknown; choices?: ToolChoices; fetchedAt?: string; source: string };
export type ToolCall = (route: string, params?: Record<string, string | number | undefined>, method?: 'GET' | 'POST') => Promise<Json>;
type Tools = { call: ToolCall; cached: ReturnType<typeof registerCache>; count: () => Promise<void> };

const toolFail = (message: string, status = 400): never => { throw Object.assign(new Error(message), { status }); };
const toolSame = (a?: string, b?: string) => !!a && !!b && a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
const toolPlaceName = /^[A-Za-z][A-Za-z .()'-]{1,79}$/;

// A value checked for its kind. Returns undefined for an empty optional value.
function toolCheck(p: ToolParam, raw: string): string | undefined {
  const v = raw.trim();
  if (!v) { if (p.required) toolFail(`Fill in: ${p.label}`); return undefined; }
  const ok = (test: boolean) => test ? v : toolFail(`Check: ${p.label}`);
  switch (p.kind) {
    case 'number': return ok(/^\d{1,12}$/.test(v));
    case 'year': return ok(/^(19|20)\d{2}(-\d{2})?$/.test(v));
    case 'page': return ok(/^[1-9]\d{0,3}$/.test(v));
    case 'pincode': return ok(/^[1-9]\d{5}$/.test(v));
    case 'lat': return ok(/^-?\d{1,2}(\.\d{1,8})?$/.test(v) && Math.abs(Number(v)) <= 90);
    case 'lon': return ok(/^-?\d{1,3}(\.\d{1,8})?$/.test(v) && Math.abs(Number(v)) <= 180);
    case 'id': return ok(p.name === 'ipr_id' ? /^P[0-9A-Fa-f]{16}$/.test(v) : /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}$/.test(v));
    case 'select': return ok(!!p.options?.includes(v));
    case 'toggle': return /^(1|true|on|yes)$/i.test(v) ? p.value : undefined;
    case 'district': case 'tehsil': case 'village': case 'city': return ok(toolPlaceName.test(v));
    default: return ok(v.length <= (p.name === 'q' ? 300 : 120) && /^[\p{L}\p{M}\p{N} .,/()&:_'#+-]+$/u.test(v));
  }
}

export async function runTool(toolId: string, query: URLSearchParams, tools: Tools, who: { sellerAdmin: boolean }): Promise<ToolAnswer> {
  const tool = registerTool(toolId) || toolFail('Choose a record to look up.');
  if (tool.seller && !who.sellerAdmin) toolFail('Only Seller Studio owners and managers can see the wallet.', 403);
  const values: Record<string, string> = {};
  let state: number | undefined;
  // The state comes first: the other places are looked up inside it.
  for (const p of tool.params) if (p.kind === 'state') {
    const v = toolCheck(p, query.get(p.name) || '');
    if (v) { state = iprStateCode(v) || toolFail('Choose a state.'); values[p.name] = String(state); }
  }
  for (const p of tool.params) {
    if (p.kind === 'state') continue;
    const code = (query.get(p.name + '_code') || '').trim();
    if (['district', 'tehsil', 'village', 'city'].includes(p.kind) && code) {
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(code)) toolFail(`Check: ${p.label}`);
      values[p.name] = code; continue;
    }
    // The one-call plot lookup takes a typed village; one picked from its choices goes as the village's code.
    if (p.name === 'village' && p.kind === 'text' && /^\d{1,12}$/.test(code)) { values.village = code; continue; }
    const v = toolCheck(p, query.get(p.name) || '');
    if (v === undefined) continue;
    if (['district', 'tehsil', 'village', 'city'].includes(p.kind)) {
      if (!state) toolFail('Choose a state.');
      const found = await toolPlace(p, v, state!, tools);
      if ('choices' in found) return { tool: tool.id, choices: found.choices, source: toolSource };
      values[p.name] = found.code;
    } else values[p.name] = v;
  }
  // Long answers come in parts: "Load the rest" asks for the next one.
  const part = (query.get('part') || '').trim();
  if (part) values.part = /^[1-9]\d{0,2}$/.test(part) ? part : toolFail('Check the part number.');
  return toolFetch(tool, values, tools);
}

// A place's code from its name, or choices to pick from.
async function toolPlace(p: ToolParam, name: string, state: number, { call, cached }: Tools): Promise<{ code: string } | { choices: ToolChoices }> {
  const choose = (options: { value: string; label: string }[]) => ({ choices: { param: p.name, label: p.label, options: options.slice(0, 30) } });
  if (p.kind === 'district') {
    const list = (await cached(`districts:${state}`, 30 * toolDay, async () => iprDistricts(await call(`/state/${state}/districts`)))).data;
    const hit = iprPickDistrict(list, name);
    return hit ? { code: String(hit.lgd) } : choose(list.filter(d => d.name.toLowerCase().startsWith(name.slice(0, 2).toLowerCase())).map(d => ({ value: String(d.lgd), label: d.name })));
  }
  if (p.kind === 'city') {
    const cities = (await cached(`cities:${state}`, 30 * toolDay, async () => legalList((await call('/cities', { state })).cities)
      .map(c => ({ code: String(c.code ?? ''), name: legalText(c.name) || '', properties: Number(c.properties) || 0 })).filter(c => /^[A-Za-z0-9_-]{1,40}$/.test(c.code) && c.name))).data || [];
    const hit = pickCity(cities, name);
    return hit ? { code: hit.code } : choose(cities.slice(0, 30).map(c => ({ value: c.code, label: c.name })));
  }
  if (p.kind === 'tehsil') {
    const list = (await cached(`tehsils:${state}:${name.toLowerCase()}`, 30 * toolDay, async () => legalList((await call('/search', { q: name, limit: 50 })).tehsils)
      .map(t => ({ lgd: Number(t.lgd ?? t.code) || 0, name: legalText(t.name) || '', district: legalText((t.district as Json | undefined)?.name, t.district), state: legalText((t.state as Json | undefined)?.name, t.state), stateLgd: Number((t.state as Json | undefined)?.lgd) || 0 }))
      .filter(t => t.lgd && t.name && (t.stateLgd ? t.stateLgd === state : !t.state || iprStateCode(t.state) === state)))).data;
    const exact = list.filter(t => toolSame(t.name, name));
    return exact.length === 1 ? { code: String(exact[0].lgd) } : choose((exact.length ? exact : list).map(t => ({ value: String(t.lgd), label: [t.name, t.district].filter(Boolean).join(', ') })));
  }
  // A village: the same kept search as the legal check uses.
  const stateName = iprStateNames[state];
  const list = (await cached(`villages:${state}:${name.toLowerCase()}`, 30 * toolDay, async () =>
    iprVillages(await call('/search', { q: name, limit: 50 })).filter(v => (v.stateLgd ?? 0) === state || (v.state || '').toLowerCase() === stateName.toLowerCase()))).data;
  const exact = list.filter(v => toolSame(v.name, name));
  return exact.length === 1 ? { code: String(exact[0].lgd) } : choose((exact.length ? exact : list).map(v => ({ value: String(v.lgd), label: [v.name, v.tehsil, v.district].filter(Boolean).join(', ') })));
}

// A plot search also returns near matches and "related" plots. Only the number asked for is shown, or, when the register holds it
// only in parts, its sub-divisions (123 gives 123/1 and 123/2). When a sub-division has no record of its own (123/2A), the main
// survey number is offered with a note saying so. Nothing left means nothing was found.
export function toolOnlyPlot(data: unknown, plot: string): unknown {
  if (!data || typeof data !== 'object') return data;
  const plain = (v: unknown) => String(v ?? '').toUpperCase().replace(/\s+/g, '').replace(/-/g, '/'), want = plain(plot);
  const { matches, plots, related, subdivision, ...rest } = (Array.isArray(data) ? { matches: data } : data) as Json;
  const listed = legalList(matches ?? plots), others = legalList(related);
  if (!listed.length && !others.length && !subdivision) return data;
  const exact = listed.filter(x => plain(x.plot_no) === want), shown = exact.length ? exact : listed.filter(x => plain(x.plot_no).startsWith(want + '/'));
  if (shown.length) return { ...rest, matches: shown };
  const parent = legalText((subdivision as Json | undefined)?.parent_ipr_id);
  if (!parent) return null;
  const main = [...listed, ...others].find(x => x.ipr_id === parent) || { plot_no: want.split('/')[0], ipr_id: parent };
  return { ...rest, note: `Survey number ${plot} has no land record of its own yet. Only the main survey number ${main.plot_no} is listed, and its records may not cover ${plot}.`, matches: [main] };
}

async function toolFetch(tool: RegisterTool, values: Record<string, string>, { call, cached, count }: Tools): Promise<ToolAnswer> {
  let path = tool.path;
  const params: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (path.includes(`{${name}}`)) path = path.replace(`{${name}}`, encodeURIComponent(value));
    else params[name] = value;
  }
  if (/\{\w+\}/.test(path)) toolFail('Fill in every required field.');
  // A place code in the path already says where: those calls refuse a state ("Unknown parameter"), which is only used to find the code.
  if (path !== tool.path && !tool.path.includes('{state}')) delete params.state;
  // A village's outlines are drawn as one map, so they are asked for whole: otherwise they come in parts, each a paid call.
  if (tool.id === 'village-plots' && params.geometry && !params.plot) params.full = 'true';
  // A mandal's villages fill one dropdown.
  if (tool.id === 'tehsil-villages') params.full = 'true';
  const load = async () => {
    if (!tool.free) await count();
    const data = toolRedact(await call(path, params, tool.post ? 'POST' : 'GET'));
    if (JSON.stringify(data).length > 2500000) toolFail('This answer is too large. Choose a smaller map area, a page, or a narrower search.', 413);
    return data;
  };
  if (!tool.days) return { tool: tool.id, data: await load(), fetchedAt: new Date().toISOString(), source: toolSource };
  const key = `tool:${tool.id}:${path}?${Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&')}`;
  let found;
  try { found = await cached(key, tool.days * toolDay, () => load().catch((error: { status?: number }) => { if (error?.status === 404) return null; throw error; })); }
  catch (error) {
    // Several villages of the typed name hold the plot: the buyer picks one.
    const options = legalList((error as { candidates?: unknown }).candidates).map(v => ({ value: String(v.lgd ?? ''), label: [v.name, v.tehsil, v.district].filter(Boolean).join(', ') })).filter(o => /^\d+$/.test(o.value));
    if (!options.length) throw error;
    return { tool: tool.id, choices: { param: 'village', label: 'Revenue village', options }, source: toolSource };
  }
  // A town's name can also be a small village elsewhere ("Nellore"), while the town's land is under longer names
  // ("Nellore (M Corp. + Og)"). When nothing is found, those are offered.
  if (tool.id === 'plot-lookup' && !found.data && params.village && !/^\d+$/.test(params.village)) {
    const typed = params.village.toLowerCase(), state = Number(params.state);
    const list = (await cached(`villages:${state}:${typed}`, 30 * toolDay, async () =>
      iprVillages(await call('/search', { q: params.village, limit: 50 })).filter(v => (v.stateLgd ?? 0) === state || (v.state || '').toLowerCase() === iprStateNames[state]!.toLowerCase()))).data;
    const similar = list.filter(v => v.name.toLowerCase().startsWith(typed + ' '));
    if (similar.length) return { tool: tool.id, choices: { param: 'village', label: 'Revenue village', options: similar.map(v => ({ value: String(v.lgd), label: [v.name, v.tehsil, v.district].filter(Boolean).join(', ') })) }, source: toolSource };
  }
  const data = tool.id === 'village-plots' && params.plot ? toolOnlyPlot(found.data, params.plot) : found.data;
  return { tool: tool.id, data, fetchedAt: found.fetchedAt, source: toolSource };
}
