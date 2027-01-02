// Finds the translation of a text shown on screen in one language's table (English text -> translation).
// Beside the exact text it understands: different capitals, numbers inside the text ("9 rooms" uses "{count} rooms"), sentences
// built with a name ("New enquiry from {name}"), a label before a value ("Plot: 30 ft"), parts joined by " · ", and marks
// around the text ("Bedrooms *"). Used by the buyer and seller apps.
export type Table = Record<string, string>;
type Pattern = { match: RegExp; names: string[]; value: string };
// Short codes (SE, 12, G+1) are the same in every language.
const code = /^[NSEWC0-9+.%/ -]{1,8}$/;
const number = /\d[\d,]*(?:\.\d+)?/g, placeholder = /\{(\w+)\}/g;

// "Floor 2 of 3" -> "Floor {0} of {1}" with the numbers taken out, so one stored text serves every number.
export function numberTemplate(text: string) {
  const values: string[] = [];
  const template = text.replace(number, found => `{${values.push(found) - 1}}`);
  return { template, values };
}
export const fillTemplate = (text: string, values: string[]) => text.replace(/\{(\d+)\}/g, (whole, index: string) => values[Number(index)] ?? whole);

export function createLookup(table: Table) {
  const lower = new Map<string, string>(), templates = new Map<string, string>(), patterns: Pattern[] = [];
  for (const [key, value] of Object.entries(table)) {
    if (!lower.has(key.toLowerCase())) lower.set(key.toLowerCase(), value);
    if (!/\{\w+\}/.test(key)) continue;
    // The same key with its placeholders and numbers counted from 0, for texts whose values are all numbers.
    const order: string[] = [];
    const counted = key.replace(/\{\w+\}|\d[\d,]*(?:\.\d+)?/g, found => `{${order.push(found) - 1}}`).toLowerCase();
    if (!templates.has(counted)) templates.set(counted, value.replace(/\{\w+\}/g, found => order.includes(found) ? `{${order.indexOf(found)}}` : found));
    // A sentence needs a few fixed words, so it cannot match a chat message or a property title by accident.
    if ((key.replace(placeholder, ' ').match(/[A-Za-z]{2,}/g) ?? []).length < 3) continue;
    const names: string[] = [];
    const source = key.split(/(\{\w+\})/).map((part, index, parts) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(name);
      // An ending right after a word (level{v1} for level / levels) may be empty.
      return /[a-z]$/.test(parts[index - 1] ?? '') ? '(\\w{0,2}| on every floor)' : '(.+?)';
    }).join('');
    patterns.push({ match: new RegExp(`^${source}$`), names, value });
  }
  // The sentence with the most fixed words is tried first.
  patterns.sort((a, b) => b.match.source.length - a.match.source.length);

  const own = (key: string) => Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
  const simple = (key: string): string | undefined => {
    const exact = own(key) ?? lower.get(key.toLowerCase());
    if (exact !== undefined) return exact;
    const { template, values } = numberTemplate(key);
    const counted = values.length ? templates.get(template.toLowerCase()) : undefined;
    return counted === undefined ? undefined : fillTemplate(counted, values);
  };
  // A word used inside a sentence is translated too when it has a translation of its own; names stay as they are.
  const part = (text: string): string => simple(text) ?? (text.startsWith(' ') ? ` ${part(text.slice(1))}` : words(text));
  // A list of such words: "south, east, south-east".
  const words = (text: string) => { const each = text.split(', ').map(simple); return each.length > 1 && !each.includes(undefined) ? each.join(', ') : text; };

  function find(key: string, depth: number): string | undefined {
    const direct = simple(key);
    if (direct !== undefined) return direct;
    if (key.length >= 8 && key.length <= 900) for (const pattern of patterns) {
      const found = pattern.match.exec(key);
      if (!found) continue;
      const values = Object.fromEntries(pattern.names.map((name, index) => [name, found[index + 1]]));
      return pattern.value.replace(placeholder, (whole, name: string) => name in values ? part(values[name]) : whole);
    }
    if (depth > 3) return undefined;
    // Sentences after each other, and lists: "Ground floor: Kitchen in SE; Floor 2: Kitchen in SW." Every part must be known.
    for (const joint of [/((?<=[.!?])\s+(?=[A-Z0-9]))/, /(;\s+)/, /(,\s+)/]) {
      const list = key.split(joint);
      if (list.length < 3 || list.length > 41) continue;
      const translated = list.map((piece, index) => index % 2 || code.test(piece) ? piece : find(piece, depth + 1));
      if (!translated.includes(undefined)) return translated.join('');
    }
    // A label and its number: "Show advertisement 2".
    const numbered = /^(.*[a-z]) (\d+)$/.exec(key), base = numbered ? simple(numbered[1]) : undefined;
    if (base !== undefined) return `${base} ${numbered![2]}`;
    // A layout's letter and a wall's side: "Option B", "NE of north wall".
    const option = /^Option ([A-Z])$/.exec(key), optionText = option ? own('Option {v0}') : undefined;
    if (optionText) return optionText.replace('{v0}', () => option![1]);
    const wall = /^([NSEWC]{1,2}) of (north|south|east|west) wall$/.exec(key), wallText = wall ? own('{v0} of {v1} wall') : undefined;
    if (wallText) return wallText.replace('{v0}', () => wall![1]).replace('{v1}', () => part(wall![2]));
    const stairs = /^Staircase is in ([NSEWC, ]+) on every floor\.$/.exec(key), stairsText = stairs ? own('Staircase is in {v0} on every floor.') : undefined;
    if (stairsText) return stairsText.replace('{v0}', () => stairs![1]);
    // A room and its compass side: "Kitchen in SE".
    const placed = /^(.+) in ([NSEWC]{1,2})([.]?)$/.exec(key), where = placed ? own('{v0} in {v1}') : undefined, room = where ? simple(placed![1]) : undefined;
    if (where && room !== undefined) return where.replace('{v0}', () => room).replace('{v1}', () => placed![2]) + placed![3];
    // Parts joined by a dot or a line break: every part with words must be known.
    const pieces = key.split(/(\s*\n\s*|\s+[·|]\s+)/);
    if (pieces.length > 1) {
      const shown = pieces.map((piece, index) => index % 2 || code.test(piece) || !/[A-Za-z]{2}/.test(piece) ? piece : find(piece, depth + 1));
      return shown.includes(undefined) ? undefined : shown.join('');
    }
    // Marks around the text: "· Video", "Bedrooms *", "Edited ·".
    const marked = /^([^A-Za-z0-9{]*)(.*?)([^A-Za-z0-9})%]*)$/.exec(key);
    if (marked && (marked[1] || marked[3]) && marked[2]) {
      const inner = simple(marked[2]);
      if (inner !== undefined) return marked[1] + inner + marked[3];
    }
    // "Label: value" when the label is known.
    const labelled = /^([^:]{2,60}):\s+(.+)$/.exec(key), label = labelled ? simple(labelled[1]) ?? simple(`${labelled[1]}:`)?.replace(/:$/, '') : undefined;
    if (labelled && label !== undefined) return `${label}: ${find(labelled[2], depth + 1) ?? labelled[2]}`;
    return undefined;
  }

  const known = new Map<string, string | undefined>();
  return (key: string) => {
    if (known.has(key)) return known.get(key);
    const result = find(key, 0);
    if (known.size > 4000) known.clear();
    known.set(key, result);
    return result;
  };
}
