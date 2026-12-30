// Airaa, the iSmart Realty assistant. Google Gemini answers every message. It is used only when its key is set on the server that
// runs /api/buyer (Seller Studio). Without a key, or if Gemini fails, the assistant says it could not answer right now.
// Gemini is given the place names that have listings, the recent conversation and the question. It answers in JSON: a reply, and
// when the person asks to find properties, the search filters. The server applies those filters to the published listings
// (chatbot-search.ts) and shows the matches as cards beside the reply.
import { botCleanQuery, type BotQuery, type BotRole } from './chatbot-search';
import { GEMINI_CHAT_URL } from '../config/external-services';

export type BotTurn = { from: 'user' | 'bot'; text: string };
export type BotAiKeys = { gemini?: string };
export type BotAiFetch = (url: string, init: RequestInit) => Promise<Response>;
export type BotAiAnswerResult = { reply: string; search?: BotQuery; tokens?: number };
type BotAiService = { name: string; url: string; key: string; model: string; extra: Record<string, unknown> };

const botAiEnv = (name: string) => (typeof process !== 'undefined' && process.env?.[name]?.trim()) || '';
export function botAiKeys(): BotAiKeys { return { gemini: botAiEnv('GEMINI_API_KEY') }; }

// The services the photo check uses (the photo check passes its own request body).
export function botAiServices(keys: BotAiKeys, model = botAiEnv('GEMINI_MODEL') || 'gemini-3.5-flash-lite'): BotAiService[] {
  const services: BotAiService[] = [];
  if (keys.gemini) services.push({ name: 'Google Gemini', url: GEMINI_CHAT_URL, key: keys.gemini, model, extra: { reasoning_effort: 'low', max_tokens: 2000 } });
  return services;
}

// The recent messages, sent by the app so that follow-up questions make sense. Anything malformed is dropped.
export function botCleanHistory(value: unknown): BotTurn[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is BotTurn => !!x && typeof x === 'object' && (x.from === 'user' || x.from === 'bot') && typeof x.text === 'string' && !!x.text.trim()).map(x => ({ from: x.from, text: x.text.trim() }));
}

export function botAiPrompt(role: BotRole, cities: string[], previous?: BotQuery) {
  return [
    `You are Airaa, the assistant inside iSmart Realty, a property app for Andhra Pradesh and Telangana, India. You are talking to a ${role === 'seller' ? 'property seller using Seller Studio' : 'home or land buyer'}.`,
    'Answer with only one JSON object, in this form: {"reply": "your answer", "search": null}.',
    'Only the newest message decides the search. Earlier messages help you understand follow-up words such as "that", "cheaper" or "same area". Do not copy a city, locality, price limit, property type, bedrooms or purpose from an earlier message unless the newest message repeats it or clearly continues it.',
    'You have no market price data. Do not state average prices, price ranges, price per square foot or other statistics. Say that you do not have that data and suggest a property search instead.',
    'Set "search" to an object only when the person asks to find properties, using the fields "city", "locality", "type" (Apartment, House, Plot, Farm land or Commercial), "purpose" (Sale or Rent), "bedrooms" (a number), "minPrice" and "maxPrice" (in rupees), and "facing" (east, west, north, south, north-east, north-west, south-east or south-west). Otherwise set it to null.',
    previous ? `The previous search was ${JSON.stringify(previous)}.` : '',
    previous ? 'Reuse the previous search only when the new message continues it, such as "under 5 lakhs", "2 BHK instead" or "same area". If the new message names a different place, a different property type or a different purpose, or is a new question, start a new search with only the fields the person actually mentioned. Never add a price limit, purpose or other filter the person did not ask for in this message.' : '',
    `${cities.length ? `Places with listings: ${cities.slice(0, 30).join(', ')}.` : 'No places with listings are known right now.'}`,
  ].filter(Boolean).join('\n');
}

// Reads Gemini's JSON answer. A plain-text answer is used as the reply.
export function botAiParse(content: string): BotAiAnswerResult | undefined {
  const text = content.trim();
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const data = JSON.parse(text.slice(start, end + 1)) as { reply?: unknown; search?: unknown };
      if (typeof data.reply === 'string') return { reply: data.reply, search: botCleanQuery(data.search) };
    } catch { /* Not a complete JSON object: the text is used as the reply below. */ }
  }
  if (text.startsWith('{') || text.includes('"reply"')) {
    const match = text.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (!match) return undefined;
    try { return { reply: JSON.parse(`"${match[1]}"`) as string }; } catch { return undefined; }
  }
  return text ? { reply: text } : undefined;
}

// Returns Gemini's answer (the reply, and the search filters when the person asked for properties), or undefined when no service could answer.
// Personal details are taken out before a message leaves the server: email addresses, PANs, Aadhaar numbers and mobile numbers.
export const botRedact = (text: string) => text
  .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email removed]')
  .replace(/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/g, '[PAN removed]')
  .replace(/(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/g, '[Aadhaar removed]')
  .replace(/(?<!\d)(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)/g, '[mobile number removed]');

export async function botAiAnswer(input: { message: string; role: BotRole; cities: string[]; history: BotTurn[]; previous?: BotQuery }, options: { keys?: BotAiKeys; fetcher?: BotAiFetch } = {}): Promise<BotAiAnswerResult | undefined> {
  const messages = [
    { role: 'system', content: botAiPrompt(input.role, input.cities, input.previous) },
    ...input.history.map(turn => ({ role: turn.from === 'user' ? 'user' : 'assistant', content: botRedact(turn.text) })),
    { role: 'user', content: botRedact(input.message) },
  ];
  for (const service of botAiServices(options.keys ?? botAiKeys(), botAiEnv('CHAT_GEMINI_MODEL') || 'gemini-3.1-flash-lite')) {
    try {
      const response = await (options.fetcher || fetch)(service.url, {
        method: 'POST', headers: { Authorization: `Bearer ${service.key}`, 'Content-Type': 'application/json' },
        // The lightest thinking level: a short answer or a search filter needs no more, and it replies about twice as fast.
        body: JSON.stringify({ model: service.model, messages, reasoning_effort: 'minimal' }),
      });
      if (!response.ok) { console.error(`Assistant AI: ${service.name} answered ${response.status}`); continue; }
      const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[]; usage?: { total_tokens?: number } };
      const choice = body?.choices?.[0];
      const parsed = typeof choice?.message?.content === 'string' ? botAiParse(choice.message.content) : undefined;
      // The tokens Gemini counted for this reply (including its hidden reasoning) decide the coin charge.
      if (parsed?.reply) return { ...parsed, tokens: Number(body.usage?.total_tokens) || 0 };
      console.error(`Assistant AI: ${service.name} sent an empty answer`);
    } catch (error) { console.error(`Assistant AI: ${service.name} failed:`, error instanceof Error ? error.name : 'error'); }
  }
  return undefined;
}
