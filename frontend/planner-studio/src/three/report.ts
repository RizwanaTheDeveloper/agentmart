// The Vastu report: an A4 PDF with the project, the plot, the score and how it is made up, every floor with its zones, and what agrees and
// what does not. The pages are drawn here on a canvas, in the app's language, and put into a PDF by pdf.ts.
import brandLogo from 'virtual:brand';
import { ZONE_WORDS, sideFaces } from '../../../buyer/src/planner/compass.ts';
import { formatLength, type PlanDoc } from '../../../buyer/src/planner/model.ts';
import { pdfOfPictures, type PdfPage } from '../../../buyer/src/planner/pdf.ts';
import { cornerOf, reviewVastu, type VastuFinding } from '../../../buyer/src/planner/vastu.ts';
import { LEVEL_WORDS, READINGS, VASTU_PROFILES } from '../../../buyer/src/planner/vastu-rules.ts';
import { render } from '../render.ts';
import { createStudio, fitView } from '../state.ts';
import { LEVEL_COLOR } from '../vastu-view.ts';

export type ReportInfo = { title: string; rows: [string, string][]; date: string };
const W = 1240, H = 1754, M = 84, IW = W - 2 * M, FOOT = 90; // A4 at 150 dots to the inch
const BRAND = '#6534DC', INK = '#2E2A3D', SOFT = '#6F6A85', LINE = '#E4DEF4';
const tr = (s: string) => window.STUDIO_TR?.(s) ?? s;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function vastuReport(doc: PlanDoc, info: ReportInfo): Promise<string> {
  const review = reviewVastu(doc), logo = await new Promise<HTMLImageElement | null>(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = `data:image/png;base64,${brandLogo}`; });
  const pages: PdfPage[] = []; let c = document.createElement('canvas'), ctx = c.getContext('2d')!, y = 0;
  const box = (x: number, top: number, w: number, h: number, r: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, top, w, h, r); else ctx.rect(x, top, w, h); ctx.fill(); };
  const font = (size: number, weight = 500) => { ctx.font = `${weight} ${size}px system-ui, sans-serif`; };
  const begin = () => {
    c = document.createElement('canvas'); c.width = W; c.height = H; ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    if (logo) { const h = 84; ctx.drawImage(logo, M, 40, h * logo.width / logo.height, h); } else { font(34, 800); ctx.fillStyle = BRAND; ctx.fillText('iSmart Realty', M, 62); }
    font(22, 700); ctx.fillStyle = BRAND; ctx.textAlign = 'right'; ctx.fillText(tr('Vastu report'), W - M, 60); font(18); ctx.fillStyle = SOFT; ctx.fillText(info.date, W - M, 92); ctx.textAlign = 'left';
    ctx.fillStyle = LINE; ctx.fillRect(M, 140, IW, 2); y = 172;
  };
  const end = () => {
    font(17); ctx.fillStyle = SOFT; ctx.fillText(tr('Traditional preferences only. Not a building approval or an engineering check.'), M, H - 58, IW - 120);
    ctx.textAlign = 'right'; ctx.fillText(String(pages.length + 1), W - M, H - 58); ctx.textAlign = 'left';
    const url = c.toDataURL('image/jpeg', 0.86), bin = atob(url.slice(url.indexOf(',') + 1)), jpeg = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) jpeg[k] = bin.charCodeAt(k);
    pages.push({ jpeg, w: W, h: H });
  };
  const room = (h: number) => { if (y + h > H - FOOT) { end(); begin(); } };
  // Breaks a translated text into lines that fit.
  const lines = (text: string, w: number) => { const out: string[] = []; let line = ''; for (const word of tr(text).split(' ')) { const next = line ? `${line} ${word}` : word; if (line && ctx.measureText(next).width > w) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; };
  const para = (text: string, size = 20, color = INK, weight = 500, x = M, w = IW) => { font(size, weight); for (const l of lines(text, w)) { room(size * 1.45); font(size, weight); ctx.fillStyle = color; ctx.fillText(l, x, y, w); y += size * 1.45; } };
  const heading = (text: string, keep = 130) => { room(keep); y += 14; para(text, 30, INK, 800); y += 8; };

  begin();
  para(info.title, 46, INK, 800); para('Vastu analysis of the plan', 24, SOFT); y += 16;
  const north = review.north, corner = doc.plot.road2 ? cornerOf(doc.plot.road, doc.plot.road2, north) : null, unit = doc.unit;
  const facts: [string, string][] = [...info.rows, ['Plot size', `${formatLength(doc.plot.w, unit)} × ${formatLength(doc.plot.h, unit)}`], ['Plot faces', capital(ZONE_WORDS[sideFaces(doc.plot.road, north)])], ...(corner ? [['Corner plot', capital(ZONE_WORDS[corner])] as [string, string]] : []),
    ['True north', north ? (north > 0 ? `Turned ${north}° to the right` : `Turned ${-north}° to the left`) : 'Straight up'], ['Floors', String(doc.floors.length)], ['Rule set', VASTU_PROFILES[review.profile].label], ['How strictly', READINGS[review.reading].label]];
  const half = (IW - 20) / 2, top = y;
  facts.forEach(([label, value], k) => { const x = M + (k % 2) * (half + 20), fy = top + Math.floor(k / 2) * 84; box(x, fy, half, 72, 14, '#F7F5FC'); font(17, 600); ctx.fillStyle = SOFT; ctx.fillText(tr(label), x + 20, fy + 11, half - 40); font(22, 700); ctx.fillStyle = INK; ctx.fillText(tr(value), x + 20, fy + 36, half - 40); });
  y = top + Math.ceil(facts.length / 2) * 84 + 20;
  // The score.
  const grad = ctx.createLinearGradient(M, y, W - M, y); grad.addColorStop(0, '#6534DC'); grad.addColorStop(1, '#9B5CF6'); box(M, y, IW, 170, 24, BRAND); ctx.fillStyle = grad; ctx.fill();
  ctx.fillStyle = '#FFFFFF'; font(84, 800); ctx.fillText(String(review.score), M + 36, y + 36); const sw = ctx.measureText(String(review.score)).width; font(28, 600); ctx.fillText('/ 100', M + 48 + sw, y + 86);
  const n = (l: VastuFinding['level']) => review.findings.filter(x => x.level === l).length, sx = M + 340;
  font(28, 800); ctx.fillText(tr('Vastu score'), sx, y + 34, IW - 380); font(21, 600); ctx.fillText(tr(`${n('preferred')} preferred · ${n('acceptable')} acceptable`), sx, y + 78, IW - 380); ctx.fillText(tr(`${n('less')} less preferred · ${n('conflict') === 1 ? '1 conflict' : `${n('conflict')} conflicts`}`), sx, y + 110, IW - 380);
  y += 196;
  heading('How the score is worked out');
  const row = (cells: [string, number, 'left' | 'right'][], size: number, weight: number, color: string) => { room(36); font(size, weight); ctx.fillStyle = color; for (const [text, x, align] of cells) { ctx.textAlign = align; ctx.fillText(tr(text), x, y + 6, align === 'left' ? 640 : 220); } ctx.textAlign = 'left'; y += 34; ctx.fillStyle = LINE; ctx.fillRect(M, y, IW, 1); y += 2; };
  row([['Rule', M, 'left'], ['Marks', M + 860, 'right'], ['Counts', W - M, 'right']], 18, 700, SOFT);
  for (const p of review.parts) row([[p.label, M, 'left'], [`${Math.round(p.score * 100)}%`, M + 860, 'right'], [`${p.counts.toFixed(1)} / ${p.of.toFixed(1)}`, W - M, 'right']], 20, 500, INK);
  y += 22; para('This report reads the plan by common Vastu Shastra preferences. Traditions differ between schools and regions, and the rules can be changed in the planner. A high score is not a legal approval and is not proof of any benefit. It does not check structure, fire safety, light, air or local building rules: ask a licensed architect or engineer before building. The suggestions are ideas; nothing in the plan was changed.', 19, SOFT);

  // Every floor with its zones, then where its rooms are.
  doc.floors.forEach((f, k) => {
    end(); begin(); heading(f.name);
    const st = createStudio(), pic = document.createElement('canvas'), ph = 900; st.doc = doc; st.fi = k; st.ghost = false; st.width = IW / 1.5; st.height = ph / 1.5; st.vastu = { ...st.vastu, on: true };
    fitView(st, 14); pic.width = IW; pic.height = ph; render(pic.getContext('2d')!, st, 1.5); ctx.drawImage(pic, M, y, IW, ph); y += ph + 20;
    let lx = M; for (const l of ['preferred', 'acceptable', 'less', 'conflict'] as const) { box(lx, y + 4, 20, 20, 6, LEVEL_COLOR[l]); font(18, 600); ctx.fillStyle = INK; const text = tr(LEVEL_WORDS[l]); ctx.fillText(text, lx + 28, y + 3); lx += 60 + ctx.measureText(text).width; }
    y += 46;
    for (const x of review.findings.filter(q => q.floor === k && q.room && q.shares.length)) { const at = x.shares.slice(0, 3).map(s => `${tr(capital(ZONE_WORDS[s.zone]))} ${Math.round(s.share * 100)}%`).join(' · '); room(36); box(M, y + 9, 16, 16, 5, LEVEL_COLOR[x.level]); row([[x.name, M + 28, 'left'], [LEVEL_WORDS[x.level], W - M, 'right']], 19, 600, INK); ctx.textAlign = 'center'; font(17); ctx.fillStyle = SOFT; ctx.fillText(at, M + IW * 0.56, y - 28, 420); ctx.textAlign = 'left'; }
  });
  end(); begin();
  const list = (title: string, items: VastuFinding[], none: string) => {
    heading(title); if (!items.length) para(none, 20, SOFT);
    for (const x of items) { room(120); const from = y; ctx.fillStyle = LEVEL_COLOR[x.level]; ctx.fillRect(M, from, 6, 30); para(`${doc.floors[x.floor].name} · ${x.name} · ${LEVEL_WORDS[x.level]}`, 21, INK, 700, M + 22, IW - 22); para(x.text, 19, INK, 500, M + 22, IW - 22); if (x.advice) para(x.advice, 19, BRAND, 600, M + 22, IW - 22); if (x.swap) para(x.swap, 19, BRAND, 500, M + 22, IW - 22); para(x.why, 18, SOFT, 500, M + 22, IW - 22); y += 14; }
  };
  list('Conflicts and suggested corrections', review.findings.filter(x => x.level === 'conflict' || x.level === 'less'), 'Nothing stands in a direction that tradition avoids.');
  list('In agreement with the preferences', review.findings.filter(x => x.level === 'preferred' || x.level === 'acceptable'), 'No room stands in a preferred direction yet.');
  heading('Notes'); for (const note of review.notes) { para(note, 19); y += 6; }
  end();
  const bytes = pdfOfPictures(pages, `${info.title} - ${tr('Vastu report')}`); let bin = ''; for (let k = 0; k < bytes.length; k += 8192) bin += String.fromCharCode(...bytes.subarray(k, k + 8192));
  return `data:application/pdf;base64,${btoa(bin)}`;
}
