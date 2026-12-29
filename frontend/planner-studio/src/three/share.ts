// The share picture: one image with the iSmart Realty logo, the 3D view, the 2D plan of every floor, key facts and a line
// inviting people to plan their own home in the app. Built inside the studio page, so it looks exactly like the editor.
import brandLogo from 'virtual:brand';
import type { PlanDoc } from '../../../buyer/src/planner/model.ts';
import { render } from '../render.ts';
import { createStudio, fitView } from '../state.ts';
import { createViewer } from './viewer3d.ts';

export type CardInfo = { title: string; subtitle: string; facts: [string, string][]; note?: string };

const W = 1080, M = 48, IW = W - M * 2;
const BRAND = '#6534DC', BRAND2 = '#9B5CF6', INK = '#2E2A3D', SOFT = '#7C7791', BG = '#F7F5FC';

const image = (src: string) => new Promise<HTMLImageElement | null>(resolve => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
function fitText(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = window.STUDIO_TR?.(text) ?? text; while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

// The 3D view from the corner, roof off so the rooms and furniture show. Null when the device has no WebGL.
async function view3d(doc: PlanDoc, w: number, h: number): Promise<HTMLCanvasElement | null> {
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:-${w + 4000}px;top:0;width:${w}px;height:${h}px;pointer-events:none`;
  document.body.appendChild(box);
  try {
    const v = createViewer(box);
    try {
      v.update(doc, { floor: 'all', furniture: true, roof: false });
      v.resize(); v.resetCamera('corner');
      await v.loaded();
      const out = document.createElement('canvas'), src = v.capture();
      out.width = src.width; out.height = src.height;
      out.getContext('2d')!.drawImage(src, 0, 0); // copied at once: the WebGL buffer is cleared after this task
      return out;
    } finally { v.dispose(); }
  } catch { return null; } finally { box.remove(); }
}

// One floor drawn like the 2D editor, without selection or hints.
function plan2d(doc: PlanDoc, fi: number, w: number, h: number, scale: number) {
  const st = createStudio(), c = document.createElement('canvas');
  st.doc = doc; st.fi = fi; st.ghost = false; st.width = w; st.height = h;
  fitView(st, 18);
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  render(c.getContext('2d')!, st, scale);
  return c;
}

export async function shareCard(doc: PlanDoc, info: CardInfo): Promise<string> {
  const logo = await image(`data:image/png;base64,${brandLogo}`);
  const floors = doc.floors.slice(0, 3), n = floors.length, gap = 20;
  // Panel height follows the drawing's shape (plot plus the road strip, as fitView frames it), so the plan fills its panel.
  const { w: plotW, h: plotH, road } = doc.plot, ex = plotW + (road === 'E' || road === 'W' ? 360 : 0), ey = plotH + (road === 'N' || road === 'S' ? 360 : 0);
  const col = (IW - gap * (n - 1)) / n, planH = Math.round(Math.max(320, Math.min(760, (col - 36) * ey / ex + 36 + 40 + 30)));
  const shot = await view3d(doc, IW, 620);
  const H = 200 + 130 + (shot ? 620 + 40 : 0) + 56 + planH + 50 + 150 + 40 + 230;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

  // Header: the logo on white, and the feature name.
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, 190);
  if (logo) { const lh = 130, lw = lh * logo.width / logo.height; ctx.drawImage(logo, M - 10, 30, lw, lh); }
  else { ctx.fillStyle = BRAND; ctx.font = '800 44px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText('iSmart Realty', M, 95); }
  ctx.font = '800 22px system-ui, sans-serif'; const pill = 'HOME PLANNER', pw = ctx.measureText(pill).width + 40;
  const grad = ctx.createLinearGradient(W - M - pw, 0, W - M, 0); grad.addColorStop(0, BRAND); grad.addColorStop(1, BRAND2);
  ctx.fillStyle = grad; rounded(ctx, W - M - pw, 74, pw, 44, 22); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(pill, W - M - pw / 2, 97);
  ctx.textAlign = 'left';

  // Title.
  let y = 220;
  ctx.fillStyle = INK; ctx.font = '800 50px system-ui, sans-serif'; ctx.textBaseline = 'top'; ctx.fillText(fitText(ctx, info.title, IW), M, y);
  ctx.fillStyle = SOFT; ctx.font = '500 28px system-ui, sans-serif'; ctx.fillText(fitText(ctx, info.subtitle, IW), M, y + 66);
  y = 330;

  const panel = (x: number, py: number, w: number, h: number, draw: () => void) => {
    ctx.save(); ctx.shadowColor = 'rgba(101,52,220,0.16)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FFFFFF'; rounded(ctx, x, py, w, h, 28); ctx.fill(); ctx.restore();
    ctx.save(); rounded(ctx, x, py, w, h, 28); ctx.clip(); draw(); ctx.restore();
  };
  const tag = (text: string, x: number, ty: number) => {
    ctx.font = '700 22px system-ui, sans-serif'; const tw = ctx.measureText(text).width + 28;
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; rounded(ctx, x, ty, tw, 40, 20); ctx.fill();
    ctx.fillStyle = BRAND; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 14, ty + 21); ctx.textBaseline = 'top';
  };

  if (shot) {
    panel(M, y, IW, 620, () => ctx.drawImage(shot, M, y, IW, 620));
    tag('3D VIEW', M + 20, y + 20);
    y += 660;
  }

  ctx.fillStyle = INK; ctx.font = '800 32px system-ui, sans-serif'; ctx.textBaseline = 'top';
  ctx.fillText(n > 1 ? '2D floor plans' : '2D floor plan', M, y); y += 56;
  floors.forEach((f, k) => {
    const x = M + k * (col + gap), img = plan2d(doc, k, col, planH, 2);
    panel(x, y, col, planH, () => ctx.drawImage(img, x, y, col, planH));
    tag(f.name, x + 16, y + 16);
  });
  if (doc.floors.length > 3) { ctx.fillStyle = SOFT; ctx.font = '500 22px system-ui, sans-serif'; ctx.fillText(`+ ${doc.floors.length - 3} more floor${doc.floors.length > 4 ? 's' : ''} in the app`, M, y + planH + 10); }
  y += planH + 50;

  // Key facts.
  const facts = info.facts.slice(0, 3), fw = (IW - gap * (facts.length - 1)) / Math.max(1, facts.length);
  facts.forEach(([label, value], k) => {
    const x = M + k * (fw + gap);
    ctx.fillStyle = '#FFFFFF'; rounded(ctx, x, y, fw, 130, 24); ctx.fill();
    ctx.fillStyle = BRAND; ctx.font = '800 36px system-ui, sans-serif'; ctx.fillText(fitText(ctx, value, fw - 40), x + 22, y + 24);
    ctx.fillStyle = SOFT; ctx.font = '600 22px system-ui, sans-serif'; ctx.fillText(fitText(ctx, label, fw - 40), x + 22, y + 80);
  });
  y += 150;
  ctx.fillStyle = SOFT; ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText(fitText(ctx, info.note || 'Concept design only. Not a construction drawing or approval.', IW), M, y);

  // Footer: the invitation to plan in the app.
  const fy = H - 210, fg = ctx.createLinearGradient(0, fy, W, H); fg.addColorStop(0, BRAND); fg.addColorStop(1, BRAND2);
  ctx.fillStyle = fg; ctx.fillRect(0, fy, W, 210);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '800 38px system-ui, sans-serif'; ctx.fillText('Designed in the iSmart Realty app', M, fy + 42);
  ctx.globalAlpha = 0.92; ctx.font = '500 25px system-ui, sans-serif';
  ctx.fillText(fitText(ctx, 'Plan your own home free: Vastu layout, 2D & 3D design and budget in minutes.', IW), M, fy + 102);
  ctx.font = '700 24px system-ui, sans-serif'; ctx.fillText('iSmart Realty · Real Estate. All in One.', M, fy + 146);
  ctx.globalAlpha = 1;

  return c.toDataURL('image/jpeg', 0.88);
}
