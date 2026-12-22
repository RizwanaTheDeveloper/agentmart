// The Planner Studio's 3D view: builds a three.js scene from the plan document (the same one the 2D editor changes).
// Walls come from the room outlines (floorWalls), with real openings for doors and windows; furniture uses the CC0 Kenney
// models named in the catalogue, stretched to each item's size. Scene units are centimetres; x runs east, z runs south.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import models from 'virtual:models';
import { CATALOG_BY_ID } from '../../../buyer/src/planner/catalog.ts';
import { compoundGates, dist, floorWalls, GATE, roadEdge, pointInPolygon, projectOnSegment, type DocFloor, type DocItem, type DocOpening, type DocRoom, type PlanDoc, type Pt, type WallSeg } from '../../../buyer/src/planner/model.ts';

export type View3DOptions = { floor: number | 'all'; furniture: boolean; roof: boolean };
// loaded: resolves once every furniture model of the last update is in the scene. capture: draws now and returns the canvas
// (read it at once: the drawing buffer is not kept), for the share picture.
export type Viewer3D = { update(doc: PlanDoc, opts: View3DOptions): void; resize(): void; resetCamera(view?: 'corner' | 'top'): void; loaded(): Promise<void>; capture(): HTMLCanvasElement; dispose(): void };

const PLINTH = 45, SLAB = 15; // ground floor raised 1½ ft; floor slabs 6 in thick

// Colours by the house's look (from the plan's source settings), so the 3D view matches the 2D one.
const LOOK: Record<string, { wall: string; wallExt: string; floor: string; trim: string; roof: string }> = {
  modern: { wall: '#F4F4F6', wallExt: '#E9E9EE', floor: '#D9D6D0', trim: '#3B3F4A', roof: '#C9CCD3' },
  contemporary: { wall: '#F6F0E6', wallExt: '#EADFCB', floor: '#E2D3BC', trim: '#7A5A3A', roof: '#D8CDBB' },
  traditional: { wall: '#F5E6CF', wallExt: '#D9A673', floor: '#C98F5E', trim: '#6B3A1E', roof: '#B5583A' },
};
const ROOM_FLOOR: Record<string, string> = { bath: '#DCE7EE', kitchen: '#E8E1D4', parking: '#BDBDC2', stairs: '#D0CCC4', lift: '#B9B9BE', garden: '#8DBF74', pool: '#5EB6E6', open: '#D8D3CA' };

// ---- Models: parsed once from the bundled GLB files, then copied per item ----
const loader = new GLTFLoader();
const templates = new Map<string, Promise<THREE.Object3D | null>>();
function template(name: string): Promise<THREE.Object3D | null> {
  if (!templates.has(name)) {
    const b64 = (models as Record<string, string>)[name];
    templates.set(name, !b64 ? Promise.resolve(null) : new Promise(resolve => {
      const bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      loader.parse(bytes.buffer, '', g => resolve(g.scene), () => resolve(null));
    }));
  }
  return templates.get(name)!;
}

export function createViewer(container: HTMLElement): Viewer3D {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#EAF2FB');
  const camera = new THREE.PerspectiveCamera(45, 1, 10, 200000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false; controls.maxPolarAngle = Math.PI / 2 - 0.03; controls.screenSpacePanning = true;
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#B8C3A8', 1.6));
  const sun = new THREE.DirectionalLight('#FFF4E0', 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  let root = new THREE.Group(); scene.add(root);
  let doc: PlanDoc | null = null, generation = 0, frame = 0, pending: Promise<unknown>[] = [];
  const render = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; renderer.render(scene, camera); }); };
  controls.addEventListener('change', render);

  function resize() {
    const w = Math.max(10, container.clientWidth), h = Math.max(10, container.clientHeight);
    renderer.setSize(w, h, false); renderer.domElement.style.width = `${w}px`; renderer.domElement.style.height = `${h}px`;
    camera.aspect = w / h; camera.updateProjectionMatrix(); render();
  }
  function resetCamera(view: 'corner' | 'top' = 'corner') {
    if (!doc) return;
    const { w, h } = doc.plot, size = Math.max(w, h), c = new THREE.Vector3(w / 2, 150, h / 2);
    controls.target.copy(c);
    if (view === 'top') camera.position.set(c.x, size * 1.6, c.z + 1);
    else camera.position.set(c.x + size * 0.6, size * 1.2, c.z + size * 0.85); // about 50° down, so the rooms and their furniture show over the walls
    camera.updateProjectionMatrix(); controls.update(); render();
  }

  function dispose3(obj: THREE.Object3D) {
    obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x.dispose()); } });
  }

  function update(next: PlanDoc, opts: View3DOptions) {
    const first = !doc; doc = next; generation++; pending = [];
    const gen = generation;
    scene.remove(root); dispose3(root); root = new THREE.Group(); scene.add(root);
    const look = LOOK[next.source?.arch || 'contemporary'] || LOOK.contemporary;
    buildGround(root, next);
    // Floors stack: each starts at the top of the one below.
    let elev = PLINTH;
    const levels = next.floors.map(f => { const e = elev; elev += f.height; return e; });
    next.floors.forEach((f, k) => {
      if (opts.floor !== 'all' && k > opts.floor) return;
      const g = new THREE.Group(); g.position.y = levels[k]; root.add(g);
      buildFloor(g, f, look, k === 0);
      if (opts.furniture) placeItems(g, f, gen, k === 0);
      // The roof over the top floor shown, unless the person looks inside.
      const top = opts.floor === 'all' ? k === next.floors.length - 1 : k === opts.floor;
      if (top && opts.roof) buildRoof(g, f, look);
    });
    // Sun and shadow box sized to the plot.
    const { w, h } = next.plot, size = Math.max(w, h);
    sun.position.set(w / 2 - size * 0.6, size * 1.4, h / 2 - size * 0.9); sun.target.position.set(w / 2, 0, h / 2);
    const cam = sun.shadow.camera as THREE.OrthographicCamera; cam.left = -size; cam.right = size; cam.top = size; cam.bottom = -size; cam.near = 10; cam.far = size * 4; cam.updateProjectionMatrix();
    if (first) resetCamera();
    render();
  }

  // Furniture models arrive asynchronously; a later rebuild (generation) drops stale ones.
  function placeItems(g: THREE.Group, f: DocFloor, gen: number, ground: boolean) {
    // On the ground floor, things in a lawn, porch or parking stand on the ground, below the raised floor.
    const low = ground ? f.rooms.filter(r => r.outdoor || r.walls === false) : [];
    for (const it of f.items) {
      const c = CATALOG_BY_ID.get(it.cat), h = it.h ?? c?.h ?? 80, y = low.some(r => pointInPolygon(it, r.pts)) ? -PLINTH + (r0(low, it)?.kind === 'parking' ? 6 : 3) : 0;
      if (!c?.model) { const b = block(it, h, c?.color ?? (c?.shape === 'car' ? '#8E9AB0' : '#C8BBA8')); b.position.y = y; if (c?.shape === 'rug') b.traverse(o => { o.castShadow = false; }); g.add(b); continue; }
      for (const extra of extras(it, c.shape)) pending.push(template(extra.model).then(t => { if (gen !== generation || !t) return; const m = fitted(t, extra.item, extra.h); m.position.y = y + extra.lift; g.add(m); render(); }));
      pending.push(template(c.model).then(t => {
        if (gen !== generation) return;
        const m = t ? fitted(t, it, h) : block(it, h, '#C8BBA8'); m.position.y = y; g.add(m); render();
      }));
    }
  }
  function fitted(t: THREE.Object3D, it: DocItem, h: number) {
    const m = t.clone(true), box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
    m.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true; } });
    const inner = new THREE.Group(); inner.add(m);
    m.scale.set(it.w / Math.max(size.x, 1e-6), h / Math.max(size.y, 1e-6), it.d / Math.max(size.z, 1e-6));
    m.position.set(-(box.min.x + size.x / 2) * m.scale.x, -box.min.y * m.scale.y, -(box.min.z + size.z / 2) * m.scale.z);
    const outer = new THREE.Group(); outer.add(inner); outer.position.set(it.x, 0, it.y); outer.rotation.y = -it.rot * Math.PI / 180;
    return outer;
  }

  renderer.domElement.addEventListener('webglcontextlost', e => e.preventDefault());
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  const loaded = async () => { await Promise.all(pending); };
  const capture = () => { if (frame) { cancelAnimationFrame(frame); frame = 0; } renderer.render(scene, camera); return renderer.domElement; };
  return { update, resize, resetCamera, loaded, capture, dispose() { ro.disconnect(); controls.dispose(); dispose3(scene); renderer.dispose(); renderer.domElement.remove(); } };
}

// ---- Scene pieces ----
const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });
function boxAt(len: number, height: number, depth: number, color: string | THREE.Material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, height, depth), typeof color === 'string' ? mat(color) : color);
  m.castShadow = true; m.receiveShadow = true; return m;
}
// Places a box running along segment a→b (plan coordinates), from `y0` up by `height`, `from`/`to` cm along it.
function alongSeg(a: Pt, b: Pt, from: number, to: number, y0: number, height: number, depth: number, color: string | THREE.Material) {
  const len = dist(a, b), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, mid = (from + to) / 2;
  const m = boxAt(Math.max(0.5, to - from), height, depth, color);
  m.position.set(a.x + ux * mid, y0 + height / 2, a.y + uy * mid); m.rotation.y = -Math.atan2(uy, ux);
  return m;
}
function shapeOf(pts: Pt[]) { const s = new THREE.Shape(); pts.forEach((p, k) => k ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y)); s.closePath(); return s; }
// A flat slab from a polygon: top at y = 0, `thick` cm deep.
function slab(pts: Pt[], thick: number, color: string | THREE.Material) {
  const geo = new THREE.ExtrudeGeometry(shapeOf(pts), { depth: thick, bevelEnabled: false });
  geo.rotateX(Math.PI / 2); // plan (x, y) → scene (x, z); the extrusion now runs downwards
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color) : color); m.receiveShadow = true; m.castShadow = true; return m;
}

function buildGround(g: THREE.Group, doc: PlanDoc) {
  const { w, h, road } = doc.plot, size = Math.max(w, h);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(size * 6, size * 6), mat('#A9C98F')); grass.rotation.x = -Math.PI / 2; grass.position.set(w / 2, -1, h / 2); grass.receiveShadow = true; g.add(grass);
  const plot = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat('#D8CFBF')); plot.rotation.x = -Math.PI / 2; plot.position.set(w / 2, 0, h / 2); plot.receiveShadow = true; g.add(plot);
  const R = 900, r = road === 'N' ? [w / 2, -R / 2 - 60, w * 3, R] : road === 'S' ? [w / 2, h + R / 2 + 60, w * 3, R] : road === 'E' ? [w + R / 2 + 60, h / 2, R, h * 3] : [-R / 2 - 60, h / 2, R, h * 3];
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(r[2], r[3]), mat('#6E6F76')); roadMesh.rotation.x = -Math.PI / 2; roadMesh.position.set(r[0], 0.5, r[1]); roadMesh.receiveShadow = true; g.add(roadMesh);
  // A low compound wall. On the road side it opens for the gates (compoundGates: the car gate in front of the car porch, the
  // walk-in gate by the main door), with a pillar each side; the car gate is shown slid open, the walk-in gate swung open.
  const cw = mat('#CFC6B8'), pillarMat = mat('#B9AE9C'), iron = mat('#3E424C', { metalness: 0.5, roughness: 0.45 });
  const [ra, rb] = roadEdge(doc.plot), len = dist(ra, rb), ux = (rb.x - ra.x) / len, uy = (rb.y - ra.y) / len, nx = -uy, ny = ux; // n: into the plot
  const edges: [Pt, Pt][] = [[{ x: 0, y: 0 }, { x: w, y: 0 }], [{ x: w, y: 0 }, { x: w, y: h }], [{ x: w, y: h }, { x: 0, y: h }], [{ x: 0, y: h }, { x: 0, y: 0 }]];
  for (const [a, b] of edges) if (!(a.x === ra.x && a.y === ra.y && b.x === rb.x && b.y === rb.y)) g.add(alongSeg(a, b, 0, dist(a, b), 0, 90, 15, cw));
  const gates = compoundGates(doc), P = GATE.pillar;
  let from = 0;
  for (const gt of gates) { if (gt.from - P > from) g.add(alongSeg(ra, rb, from, gt.from - P, 0, 90, 15, cw)); from = gt.to + P; }
  if (from < len) g.add(alongSeg(ra, rb, from, len, 0, 90, 15, cw));
  const at = (t: number, inward: number) => ({ x: ra.x + ux * t + nx * inward, y: ra.y + uy * t + ny * inward });
  for (const gt of gates) {
    for (const t of [gt.from - P / 2, gt.to + P / 2]) { const c = at(t, 0), m = boxAt(P, 130, P, pillarMat); m.position.set(c.x, 65, c.y); m.castShadow = true; g.add(m); }
    const width = gt.to - gt.from, leaf = gatePanel(width, gt.kind === 'car' ? 120 : 110, iron);
    if (gt.kind === 'car') {
      // Slid open behind the wall, on a side with room that keeps the other gate clear.
      const clear = (lo: number, hi: number) => lo >= 0 && hi <= len && gates.every(o => o === gt || hi <= o.from - P || lo >= o.to + P);
      const after = clear(gt.to + P, gt.to + P + width), before = clear(gt.from - P - width, gt.from - P);
      const t = after || !before ? gt.to + P + width / 2 : gt.from - P - width / 2, c = at(t, 25);
      leaf.position.set(c.x, 4, c.y); leaf.rotation.y = -Math.atan2(uy, ux);
    } else {
      const c = at(gt.from, width / 2); // hinged on the first pillar, swung into the plot
      leaf.position.set(c.x, 4, c.y); leaf.rotation.y = -Math.atan2(ny, nx);
    }
    g.add(leaf);
  }
}
// A metal gate leaf: frame and vertical bars, centred on its own origin, along x.
function gatePanel(length: number, height: number, m: THREE.Material) {
  const gp = new THREE.Group(), bar = (w: number, h: number, x: number, y: number) => { const b = boxAt(w, h, 4, m); b.position.set(x, y, 0); b.castShadow = true; gp.add(b); };
  bar(length, 6, 0, height - 3); bar(length, 6, 0, 3); bar(length, 4, 0, height * 0.55);
  const n = Math.max(2, Math.round(length / 14));
  for (let k = 0; k <= n; k++) bar(k === 0 || k === n ? 6 : 2.5, height, -length / 2 + length * k / n, height / 2);
  return gp;
}

function roomFloorColor(r: DocRoom, look: { floor: string }) { return r.outdoor && r.kind !== 'pool' ? ROOM_FLOOR.garden : ROOM_FLOOR[r.kind] || look.floor; }

function buildFloor(g: THREE.Group, f: DocFloor, look: typeof LOOK.modern, ground: boolean) {
  for (const r of f.rooms) {
    if (r.outdoor || r.walls === false) {
      // Lawns, pools and porches sit at ground level, not on the raised plinth.
      if (!ground) continue;
      const m = slab(r.pts, r.kind === 'pool' ? 2 : 4, r.kind === 'pool' ? mat('#4FA9DD', { roughness: 0.2, metalness: 0.1 }) : roomFloorColor(r, look));
      m.position.y = -PLINTH + (r.kind === 'parking' ? 6 : 3); g.add(m);
      if (r.kind === 'garden' || (r.outdoor && r.kind !== 'pool')) addTrees(g, r);
      continue;
    }
    const m = slab(r.pts, ground ? PLINTH : SLAB, roomFloorColor(r, look)); g.add(m);
    if (r.kind === 'stairs') g.add(stairs(r, f.height));
    if (r.kind === 'lift') { const b = bbox(r.pts); const shaft = boxAt(b.w - 20, f.height - 5, b.h - 20, mat('#A7A9B2', { metalness: 0.4, roughness: 0.4 })); shaft.position.set(b.x + b.w / 2, (f.height - 5) / 2, b.y + b.h / 2); g.add(shaft); }
  }
  const segs = floorWalls(f), H = f.height - SLAB;
  for (const s of segs) buildWall(g, s, f.openings, H, s.ext ? look.wallExt : look.wall, look.trim);
}
const r0 = (rooms: DocRoom[], p: Pt) => rooms.find(r => pointInPolygon(p, r.pts));
function bbox(pts: Pt[]) { const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }

// A wall segment with gaps for its doors and windows (sill below, lintel above), plus the door leaves and glass.
function buildWall(g: THREE.Group, s: WallSeg, openings: DocOpening[], H: number, color: string, trim: string) {
  const len = dist(s.a, s.b); if (len < 1) return;
  const wallMat = mat(color), cuts: { from: number; to: number; o: DocOpening }[] = [];
  for (const o of openings) { const q = projectOnSegment(o, s.a, s.b); if (q.d > 3) continue; const at = q.t * len; cuts.push({ from: Math.max(0, at - o.width / 2), to: Math.min(len, at + o.width / 2), o }); }
  cuts.sort((p, q) => p.from - q.from);
  // Each end is pushed out by half the thickness, so corners close.
  const ext = s.t / 2;
  let at = -ext;
  const piece = (from: number, to: number, y0: number, h: number) => { if (to - from > 0.5 && h > 0.5) g.add(alongSeg(s.a, s.b, from, to, y0, h, s.t, wallMat)); };
  for (const c of cuts) {
    if (c.from < at) continue; // overlapping openings: keep the first
    piece(at, c.from, 0, H);
    const isWindow = c.o.kind === 'window', sill = isWindow ? Math.max(0, c.o.sill ?? 90) : 0, top = Math.min(H - 5, sill + c.o.height);
    piece(c.from, c.to, 0, sill); piece(c.from, c.to, top, H - top);
    if (isWindow) {
      g.add(alongSeg(s.a, s.b, c.from, c.to, sill, top - sill, 2, mat('#9CC9EA', { transparent: true, opacity: 0.38, roughness: 0.05, metalness: 0.2 })));
      g.add(alongSeg(s.a, s.b, c.from, c.to, sill - 4, 4, s.t + 4, mat(trim))); // sill ledge
    } else if (c.o.style !== 'opening') {
      // Closed door leaf in the middle of the wall; the main door is darker and panelled.
      const leaf = alongSeg(s.a, s.b, c.from + 2, c.to - 2, 0, top - 1, 5, mat(c.o.style === 'main' ? '#5A3620' : c.o.style === 'sliding' ? '#B9D7EC' : '#9B6B43', c.o.style === 'sliding' ? { transparent: true, opacity: 0.5 } : {}));
      g.add(leaf);
    }
    at = c.to;
  }
  piece(at, len + ext, 0, H);
}

// Straight-flight steps filling the stair room along its longer side, rising one floor.
function stairs(r: DocRoom, height: number) {
  const b = bbox(r.pts), g = new THREE.Group(), alongX = b.w >= b.h, run = alongX ? b.w : b.h, width = (alongX ? b.h : b.w) - 10;
  const n = Math.max(6, Math.round(height / 17.5)), tread = run / n, rise = height / n, m = mat('#BDB6AA');
  for (let k = 0; k < n; k++) {
    const step = boxAt(alongX ? tread : width, rise * (k + 1), alongX ? width : tread, m);
    step.position.set(alongX ? b.x + tread * (k + 0.5) : b.x + b.w / 2, rise * (k + 1) / 2, alongX ? b.y + b.h / 2 : b.y + tread * (k + 0.5));
    g.add(step);
  }
  return g;
}

function buildRoof(g: THREE.Group, f: DocFloor, look: typeof LOOK.modern) {
  const H = f.height;
  for (const r of f.rooms) { if (r.outdoor || r.walls === false) continue; const m = slab(r.pts, SLAB, look.roof); m.position.y = H; g.add(m); } // the roof slab's top is the floor height
  // A parapet on the outer walls.
  for (const s of floorWalls(f)) if (s.ext) g.add(alongSeg(s.a, s.b, -s.t / 2, dist(s.a, s.b) + s.t / 2, H, 90, s.t, mat(look.wallExt)));
}

function addTrees(g: THREE.Group, r: DocRoom) {
  const b = bbox(r.pts), n = Math.max(1, Math.min(6, Math.floor(b.w * b.h / 90000)));
  for (let k = 0; k < n; k++) {
    const x = b.x + b.w * (0.2 + 0.6 * ((k * 0.618) % 1)), z = b.y + b.h * (0.25 + 0.5 * ((k * 0.382 + 0.3) % 1));
    const trunk = boxAt(18, 160, 18, '#7A5B3A'); trunk.position.set(x, 80 - PLINTH, z); g.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(80, 12, 10), mat('#5E9B4E')); crown.position.set(x, 210 - PLINTH, z); crown.castShadow = true; g.add(crown);
  }
}

// What the 2D symbol shows but the model lacks: chairs round a dining table, a television on a TV unit.
function extras(it: DocItem, shape: string): { model: string; item: DocItem; h: number; lift: number }[] {
  const at = (dx: number, dy: number, rot: number, w: number, d: number): DocItem => {
    const a = it.rot * Math.PI / 180, x = it.x + dx * Math.cos(a) - dy * Math.sin(a), y = it.y + dx * Math.sin(a) + dy * Math.cos(a);
    return { ...it, id: it.id + ':' + dx + ':' + dy, x, y, rot: (it.rot + rot) % 360, w, d };
  };
  if (shape === 'dining') {
    const n = Math.max(1, Math.round(it.w / 60)), out = [];
    for (let k = 0; k < n; k++) { const dx = -it.w / 2 + (k + 0.5) * it.w / n; out.push({ model: 'chair', item: at(dx, -it.d / 2 - 14, 0, 42, 42), h: 90, lift: 0 }, { model: 'chair', item: at(dx, it.d / 2 + 14, 180, 42, 42), h: 90, lift: 0 }); }
    return out;
  }
  if (shape === 'round' && it.w >= 90) return [0, 90, 180, 270].map(r => { const a = r * Math.PI / 180, o = it.w / 2 + 14; return { model: 'chair', item: at(Math.sin(a) * o, -Math.cos(a) * o, r, 42, 42), h: 90, lift: 0 }; });
  if (shape === 'tv') return [{ model: 'televisionModern', item: at(0, 0, 0, Math.min(it.w * 0.7, 120), 18), h: 70, lift: 50 }];
  return [];
}

function block(it: DocItem, h: number, color: string) {
  const g = new THREE.Group(), m = boxAt(it.w, h, it.d, color); m.position.y = h / 2; g.add(m);
  g.position.set(it.x, 0, it.y); g.rotation.y = -it.rot * Math.PI / 180; return g;
}
