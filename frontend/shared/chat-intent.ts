// Airaa's follow-up questions about the property just shown, for the buyer app and Seller Studio: "is this safe?" (risk),
// "what is the rate here?" (rates) and "save this" (save). Without a pointing word the message goes to the normal assistant,
// so "is it safe to buy land online?" still gets the general answer.
export type ChatAction = 'risk' | 'rates' | 'save';

export function chatAction(message: string): ChatAction | undefined {
  const lower = message.toLowerCase().trim();
  const pointing = /\b(this|it|that|this one|the first|first one|above|here|its)\b|ఇది|దీని|ఈ |यह|इस|इसे|इसका/.test(lower);
  if (/^(please\s+)?(save|shortlist|bookmark|add (it |this )?to (saved|shortlist|favou?rites?))\b|సేవ్|सेव|सहेज/.test(lower) && (pointing || /^(please\s+)?(save|shortlist|bookmark)[\s!.]*$/.test(lower))) return 'save';
  if (!pointing || /\bis it \w+ to\b/.test(lower)) return undefined;
  if (/\b(safe|risky?|risks|legal(ly)?|genuine|fraud|scam|disputes?|court|cases?|rera|title|clear|encumbrance|loans?|verify|check)\b|సురక్షిత|ప్రమాద|सुरक्षित|जोखिम|कानूनी/.test(lower)) return 'risk';
  if (/\b(rates?|price trends?|trends?|guidance|market value|land value|worth|fair price|overpriced|per (sq|yard|acre))\b|ధర|రేటు|रेट|भाव|कीमत/.test(lower)) return 'rates';
  return undefined;
}
