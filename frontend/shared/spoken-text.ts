// Prepares an assistant message for text-to-speech. Used by the buyer app and Seller Studio.
export type SpokenLang = 'en' | 'te' | 'hi';

// The voice follows the script of the text itself, not the app's language.
export function spokenLang(text: string): SpokenLang {
  const count = (pattern: RegExp) => (text.match(pattern) || []).length;
  const telugu = count(/\p{Script=Telugu}/gu), hindi = count(/\p{Script=Devanagari}/gu);
  return telugu || hindi ? (telugu >= hindi ? 'te' : 'hi') : 'en';
}

// Splits the message into short pieces, because some browsers stop in the middle of a long one. Emoji are not read out, and short
// forms are said in full: "₹48 L" becomes "48 lakh rupees".
export function spokenParts(text: string): string[] {
  const lang = spokenLang(text);
  let clean = text.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, ' ');
  if (lang === 'en') {
    const words: Record<string, string> = { Cr: 'crore', L: 'lakh', K: 'thousand' };
    clean = clean.replace(/₹\s?([\d.,]*\d)(?:\s?(Cr|L|K)\b)?/g, (_, amount, unit) => `${amount} ${unit ? `${words[unit]} ` : ''}rupees`)
      .replace(/\bsq\.? ?yd\b/gi, 'square yard').replace(/\bsq\.? ?ft\b/gi, 'square feet');
  }
  clean = clean.replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
  const parts: string[] = [];
  // A full stop inside a number, such as 8.5, does not end a sentence.
  for (const sentence of clean.split(/(?<=[.!?।:;])\s+/)) {
    let rest = sentence;
    while (rest.length > 180) {
      const space = Math.max(rest.lastIndexOf(', ', 180), rest.lastIndexOf(' ', 180));
      const end = space > 40 ? space : 180;
      parts.push(rest.slice(0, end).trim()); rest = rest.slice(end).trim();
    }
    if (/[\p{L}\p{N}]/u.test(rest)) parts.push(rest);
  }
  return parts;
}
