// A small PDF made of page pictures (JPEG), for the Vastu report: no library, no network. A4, one picture to a page. Drawing the pages as
// pictures keeps every language's letters right without embedding fonts. Pure functions.
export type PdfPage = { jpeg: Uint8Array; w: number; h: number }; // the picture's size in pixels
const A4 = { w: 595.28, h: 841.89 };
const latin = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0) & 0xff);
// Text in a PDF's details: UTF-16 as hexadecimal, so any language's letters work.
const hex = (s: string) => `<FEFF${[...Array(s.length).keys()].map(k => s.charCodeAt(k).toString(16).padStart(4, '0').toUpperCase()).join('')}>`;

export function pdfOfPictures(pages: PdfPage[], title: string, made = new Date()): Uint8Array {
  const parts: Uint8Array[] = [], at: number[] = []; let size = 0;
  const put = (p: Uint8Array | string) => { const b = typeof p === 'string' ? latin(p) : p; parts.push(b); size += b.length; };
  const object = (n: number, body: string, stream?: Uint8Array) => { at[n] = size; put(`${n} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  const two = (n: number) => String(n).padStart(2, '0'), date = `D:${made.getUTCFullYear()}${two(made.getUTCMonth() + 1)}${two(made.getUTCDate())}${two(made.getUTCHours())}${two(made.getUTCMinutes())}${two(made.getUTCSeconds())}Z`;
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  // 1: the document, 2: its pages, 3: its details; then a page, its drawing and its picture for each.
  object(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, k) => `${4 + k * 3} 0 R`).join(' ')}] >>`);
  object(3, `<< /Title ${hex(title)} /Creator ${hex('iSmart Realty Home Planner')} /CreationDate (${date}) >>`);
  pages.forEach((p, k) => {
    const n = 4 + k * 3, s = Math.min(A4.w / p.w, A4.h / p.h), w = p.w * s, h = p.h * s, draw = latin(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((A4.w - w) / 2).toFixed(2)} ${(A4.h - h).toFixed(2)} cm /Im Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /XObject << /Im ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const count = 4 + pages.length * 3, start = size;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, k) => `${String(at[k + 1]).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(size); let from = 0; for (const p of parts) { out.set(p, from); from += p.length; }
  return out;
}
