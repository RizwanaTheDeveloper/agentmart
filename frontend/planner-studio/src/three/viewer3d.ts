// The Planner Studio's 3D view: builds a three.js scene from the plan document (the same one the 2D editor changes).
// Walls come from the room outlines (floorWalls), with real openings for doors and windows; furniture uses the CC0 Kenney
// models named in the catalogue, stretched to each item's size. Scene units are centimetres; x runs east, z runs south.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import models from 'virtual:models';
import { CATALOG_BY_ID, CHAIR, chairsOf } from '../../../buyer/src/planner/catalog.ts';
import { bounds, compoundGates, dist, floorWalls, gardenTrees, GATE, isRect, RAILING, railings, roadEdge, pointInPolygon, projectOnSegment, roomClear, type DocFloor, type DocItem, type DocOpening, type DocRoom, type PlanDoc, type Pt, type WallSeg } from '../../../buyer/src/planner/model.ts';
import { roomStairs, type StairPlan } from '../../../buyer/src/planner/stairs.ts';
import { walkStart, walkStep, walkWorld, type WalkWorld } from '../walk.ts';

// walk: look round at eye level and walk through the floor picked (floor), instead of turning round the model.
export type View3DOptions = { floor: number | 'all'; furniture: boolean; roof: boolean; walk?: boolean };
// loaded: resolves once every furniture model of the last update is in the scene. capture: draws now and returns the canvas
// (read it at once: the drawing buffer is not kept), for the share picture.
export type Viewer3D = { update(doc: PlanDoc, opts: View3DOptions): void; resize(): void; resetCamera(view?: 'corner' | 'top'): void; loaded(): Promise<void>; capture(): HTMLCanvasElement; dispose(): void };

const PLINTH = 45, SLAB = 15; // ground floor raised 1½ ft; floor slabs 6 in thick
const EYE = 155, WALK_SPEED = 140, TURN_SPEED = 1.6; // eye height (cm), walking speed (cm/s), turning speed (rad/s)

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
  // Pinch or scroll zooms towards the fingers (or the pointer), not only the middle of the house, and stops short of
  // going through it or losing it in the distance (limits set from the plot in resetCamera).
  controls.zoomToCursor = true; controls.minDistance = 120;
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#B8C3A8', 1.6));
  const sun = new THREE.DirectionalLight('#FFF4E0', 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  const roomLight = new THREE.AmbientLight('#FFF6EA', 0); scene.add(roomLight); // lights the rooms when walking under the roof

  let root = new THREE.Group(); scene.add(root);
  let doc: PlanDoc | null = null, generation = 0, frame = 0, pending: Promise<unknown>[] = [];
  const render = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; renderer.render(scene, camera); }); };
  controls.addEventListener('change', render);
  // Two fingers move the 3D view; a third is kept from the controls, which would otherwise stop the pinch or jump to it.
  // When the second lands, the point the view turns about is put on the floor in the middle of the picture (nothing on screen
  // moves), so the pinch reaches as close to what is there as it should, wherever earlier moves left that point.
  const fingers = new Set<number>(), extra = new Set<number>();
  const onFinger = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    if (e.type === 'pointerdown') {
      if (e.isPrimary) { fingers.clear(); extra.clear(); }
      if (fingers.size >= 2) extra.add(e.pointerId); else fingers.add(e.pointerId);
      if (fingers.size === 2 && !extra.size && controls.enabled) aimAtFloor();
    }
    if (extra.has(e.pointerId)) e.stopPropagation();
    if (e.type === 'pointerup' || e.type === 'pointercancel') { fingers.delete(e.pointerId); extra.delete(e.pointerId); }
  };
  const FINGER_EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const;
  for (const type of FINGER_EVENTS) container.addEventListener(type, onFinger, true);
  function aimAtFloor() {
    const dir = camera.getWorldDirection(new THREE.Vector3()); if (dir.y > -0.15) return; // looking almost level: the floor is too far off
    const far = (PLINTH - camera.position.y) / dir.y;
    if (far > controls.minDistance && far < controls.maxDistance) controls.target.copy(camera.position).addScaledVector(dir, far);
  }

  function resize() {
    const w = Math.max(10, container.clientWidth), h = Math.max(10, container.clientHeight);
    renderer.setSize(w, h, false); renderer.domElement.style.width = `${w}px`; renderer.domElement.style.height = `${h}px`;
    camera.aspect = w / h; camera.updateProjectionMatrix(); render();
  }
  function resetCamera(view: 'corner' | 'top' = 'corner') {
    if (!doc) return;
    const { w, h } = doc.plot, size = Math.max(w, h), c = new THREE.Vector3(w / 2, 150, h / 2);
    controls.maxDistance = size * 4;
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
    const walk = !!opts.walk, wf = Math.min(next.floors.length - 1, opts.floor === 'all' ? 0 : opts.floor);
    // Walking: every floor and the roof are built, so each room has its ceiling.
    if (walk) opts = { ...opts, floor: 'all', roof: true };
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
      buildFloor(g, next, k, look);
      if (opts.furniture) placeItems(g, f, gen, k === 0);
      // The roof over the top floor shown, unless the person looks inside.
      const top = opts.floor === 'all' ? k === next.floors.length - 1 : k === opts.floor;
      if (top && opts.roof) buildRoof(g, next, k, look);
    });
    levelsY = levels;
    if (walk) enterWalk(next, wf); else if (walking) leaveWalk();
    // Sun and shadow box sized to the plot.
    const { w, h } = next.plot, size = Math.max(w, h);
    sun.position.set(w / 2 - size * 0.6, size * 1.4, h / 2 - size * 0.9); sun.target.position.set(w / 2, 0, h / 2);
    const cam = sun.shadow.camera as THREE.OrthographicCamera; cam.left = -size; cam.right = size; cam.top = size; cam.bottom = -size; cam.near = 10; cam.far = size * 4; cam.updateProjectionMatrix();
    if (first && !walk) resetCamera();
    render();
  }

  // ---- Walking through ----
  // wFloor: the floor the walker is on (the stairs can take them to another); wTab: the floor last picked in the tabs; z: the
  // height of the surface under their feet above the ground floor.
  let walking = false, wFloor = -1, wTab = -1, wDoc: PlanDoc | null = null, levelsY: number[] = [], yaw = 0, pitch = -0.08, pos: Pt = { x: 0, y: 0 }, z = 0, world: WalkWorld | null = null;
  const drive = { fwd: 0, turn: 0 }, keys = new Set<string>();
  let tickAt = 0, ticking = 0;
  const pad = document.createElement('div');
  pad.setAttribute('aria-label', 'Walking controls');
  pad.style.cssText = 'position:absolute;right:14px;bottom:14px;display:none;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(2,48px);gap:6px;z-index:5;touch-action:none;user-select:none';
  const padBtn = (label: string, title: string, col: number, row: number, set: (on: boolean) => void) => {
    const b = document.createElement('button');
    b.textContent = label; b.title = title; b.setAttribute('aria-label', title);
    b.style.cssText = `grid-column:${col};grid-row:${row};border:0;border-radius:12px;background:rgba(46,42,61,0.72);color:#fff;font-size:20px;cursor:pointer`;
    const on = (e: Event) => { e.preventDefault(); set(true); startTick(); }, off = () => set(false);
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    pad.appendChild(b);
  };
  padBtn('▲', 'Walk forward', 2, 1, on => { drive.fwd = on ? 1 : 0; });
  padBtn('◀', 'Turn left', 1, 2, on => { drive.turn = on ? -1 : 0; });
  padBtn('▼', 'Walk back', 2, 2, on => { drive.fwd = on ? -1 : 0; });
  padBtn('▶', 'Turn right', 3, 2, on => { drive.turn = on ? 1 : 0; });
  container.appendChild(pad);

  function enterWalk(d: PlanDoc, k: number) {
    const f = d.floors[k];
    world = walkWorld(d);
    if (!walking || k !== wTab || wDoc === null) {
      // A new walk, or another floor picked: start at the main door (ground floor) or in the floor's biggest room; on another
      // floor stay put when that spot is inside a room there.
      const keep = walking && f.rooms.some(r => r.walls !== false && !r.outdoor && pointInPolygon(pos, r.pts));
      if (!keep) { const s = walkStart(f); pos = s.p; yaw = s.yaw; pitch = -0.08; }
      wFloor = k; z = world.levels[k] ?? 0;
    } else if (wFloor >= d.floors.length) { wFloor = k; z = world.levels[k] ?? 0; }
    walking = true; wTab = k; wDoc = d;
    controls.enabled = false; camera.fov = 70; camera.near = 5; camera.updateProjectionMatrix();
    pad.style.display = 'grid'; roomLight.intensity = 1.1;
    placeEye();
  }
  function leaveWalk() {
    walking = false; wFloor = wTab = -1; wDoc = null; world = null; drive.fwd = drive.turn = 0; keys.clear(); touching.clear(); look = pinch = null;
    pad.style.display = 'none'; roomLight.intensity = 0;
    controls.enabled = true; camera.fov = 45; camera.near = 10; camera.updateProjectionMatrix();
    resetCamera('corner');
  }
  function placeEye() {
    const y = (levelsY[0] ?? PLINTH) + z + EYE;
    camera.position.set(pos.x, y, pos.y);
    camera.lookAt(pos.x + Math.cos(yaw) * Math.cos(pitch), y + Math.sin(pitch), pos.y + Math.sin(yaw) * Math.cos(pitch));
    render();
  }
  function startTick() { if (!ticking) { tickAt = performance.now(); ticking = requestAnimationFrame(tick); } }
  function tick(now: number) {
    ticking = 0;
    const fwd = drive.fwd || (keys.has('w') || keys.has('arrowup') ? 1 : keys.has('s') || keys.has('arrowdown') ? -1 : 0);
    const turn = drive.turn || (keys.has('d') || keys.has('arrowright') ? 1 : keys.has('a') || keys.has('arrowleft') ? -1 : 0);
    if (!walking || (!fwd && !turn)) return;
    const dt = Math.min(0.1, (now - tickAt) / 1000); tickAt = now;
    yaw += turn * TURN_SPEED * dt;
    const step = fwd * WALK_SPEED * dt;
    if (world) {
      // Long steps are taken in short strides so each riser is met on the way up or down.
      const n = Math.max(1, Math.ceil(Math.abs(step) / 8));
      for (let i = 0; i < n; i++) {
        const w = walkStep(world, { p: pos, z, floor: wFloor }, { x: pos.x + Math.cos(yaw) * step / n, y: pos.y + Math.sin(yaw) * step / n });
        pos = w.p; z = w.z; wFloor = w.floor;
      }
    }
    placeEye();
    ticking = requestAnimationFrame(tick);
  }
  // Dragging looks round (the view follows the finger, as when turning a photo sphere).
  // Two fingers zoom: the view narrows, as with a camera, and the walker stays where they are.
  const touching = new Map<number, Pt>();
  const apart = () => { const [a, b] = [...touching.values()]; return Math.max(1, dist(a, b)); };
  let look: { x: number; y: number; id: number } | null = null, pinch: { d: number; fov: number } | null = null;
  renderer.domElement.addEventListener('pointerdown', e => { if (!walking) return;
    if (e.isPrimary) touching.clear();
    touching.set(e.pointerId, { x: e.clientX, y: e.clientY }); renderer.domElement.setPointerCapture(e.pointerId);
    if (touching.size === 2) { look = null; pinch = { d: apart(), fov: camera.fov }; } else { pinch = null; look = { x: e.clientX, y: e.clientY, id: e.pointerId }; }
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (!walking || !touching.has(e.pointerId)) return;
    touching.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) { camera.fov = Math.max(25, Math.min(85, pinch.fov * pinch.d / apart())); camera.updateProjectionMatrix(); render(); return; }
    if (!look || e.pointerId !== look.id) return;
    yaw -= (e.clientX - look.x) * 0.005; pitch = Math.max(-0.9, Math.min(0.9, pitch + (e.clientY - look.y) * 0.004));
    look = { x: e.clientX, y: e.clientY, id: e.pointerId }; placeEye();
  });
  // After a pinch the finger still down looks round from where it is.
  const endLook = (e: PointerEvent) => { touching.delete(e.pointerId); pinch = null; const [left] = touching; look = walking && left ? { ...left[1], id: left[0] } : null; };
  renderer.domElement.addEventListener('pointerup', endLook); renderer.domElement.addEventListener('pointercancel', endLook);
  const WALK_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
  const onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (!walking || !WALK_KEYS.has(k) || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    e.preventDefault();
    if (e.type === 'keydown') { keys.add(k); startTick(); } else keys.delete(k);
  };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);

  // Furniture models arrive asynchronously; a later rebuild (generation) drops stale ones.
  function placeItems(g: THREE.Group, f: DocFloor, gen: number, ground: boolean) {
    // On the ground floor, things in a lawn, porch or parking stand on the ground, below the raised floor.
    const low = ground ? f.rooms.filter(r => r.outdoor || r.walls === false) : [];
    for (const it of f.items) {
      const c = CATALOG_BY_ID.get(it.cat), h = it.h ?? c?.h ?? 80, y = low.some(r => pointInPolygon(it, r.pts)) ? -PLINTH + (r0(low, it)?.kind === 'parking' ? 6 : 3) : 0;
      // The kitchen platform, hob and sink are built here (granite top, shutters, upper cabinets), not stretched models.
      if (c && (c.shape === 'counter' || c.shape === 'stove' || c.shape === 'sink')) { const k = kitchenPiece(it, c.shape, h, f); k.position.y += y; g.add(k); continue; }
      // The fridge too: a stretched model of one looks bulky at the sizes people give it.
      if (c?.shape === 'fridge') { const k = fridgePiece(it, h); k.position.y += y; g.add(k); continue; }
      const fx = fixtureExtras(it, c?.shape); if (fx) { fx.position.y += y; g.add(fx); }
      const made = c && builtPiece(it, c.shape, h, c.color ?? '#C8BBA8'); if (made) { made.position.y += y; g.add(made); continue; }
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
  const detach = () => { for (const type of FINGER_EVENTS) container.removeEventListener(type, onFinger, true); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); pad.remove(); if (ticking) cancelAnimationFrame(ticking); };
  const capture = () => { if (frame) { cancelAnimationFrame(frame); frame = 0; } renderer.render(scene, camera); return renderer.domElement; };
  return { update, resize, resetCamera, loaded, capture, dispose() { detach(); ro.disconnect(); controls.dispose(); dispose3(scene); renderer.dispose(); renderer.domElement.remove(); } };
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
function slab(pts: Pt[], thick: number, color: string | THREE.Material, holes: Pt[][] = []) {
  const shape = shapeOf(pts);
  for (const h of holes) { const p = new THREE.Path(); h.forEach((q, k) => k ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)); p.closePath(); shape.holes.push(p); }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.rotateX(Math.PI / 2); // plan (x, y) → scene (x, z); the extrusion now runs downwards
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color) : color); m.receiveShadow = true; m.castShadow = true; return m;
}

function buildGround(g: THREE.Group, doc: PlanDoc) {
  const { w, h, road } = doc.plot, size = Math.max(w, h);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(size * 6, size * 6), mat('#A9C98F')); grass.rotation.x = -Math.PI / 2; grass.position.set(w / 2, -1, h / 2); grass.receiveShadow = true; g.add(grass);
  // The plot itself (its own outline when it is not a rectangle).
  const plotGeo = doc.plot.pts ? new THREE.ShapeGeometry(shapeOf(doc.plot.pts)) : new THREE.PlaneGeometry(w, h);
  if (doc.plot.pts) plotGeo.rotateX(Math.PI / 2); // plan (x, y) → scene (x, z), facing up
  const plot = new THREE.Mesh(plotGeo, mat('#D8CFBF', { side: THREE.DoubleSide })); if (!doc.plot.pts) { plot.rotation.x = -Math.PI / 2; plot.position.set(w / 2, 0, h / 2); } plot.receiveShadow = true; g.add(plot);
  const R = 900, r = road === 'N' ? [w / 2, -R / 2 - 60, w * 3, R] : road === 'S' ? [w / 2, h + R / 2 + 60, w * 3, R] : road === 'E' ? [w + R / 2 + 60, h / 2, R, h * 3] : [-R / 2 - 60, h / 2, R, h * 3];
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(r[2], r[3]), mat('#6E6F76')); roadMesh.rotation.x = -Math.PI / 2; roadMesh.position.set(r[0], 0.5, r[1]); roadMesh.receiveShadow = true; g.add(roadMesh);
  // A low compound wall. On the road side it opens for the gates (compoundGates: the car gate in front of the car porch, the
  // walk-in gate by the main door), with a pillar each side; the car gate is shown slid open, the walk-in gate swung open.
  const cw = mat('#CFC6B8'), pillarMat = mat('#B9AE9C'), iron = mat('#3E424C', { metalness: 0.5, roughness: 0.45 });
  const [ra, rb] = roadEdge(doc.plot), len = dist(ra, rb), ux = (rb.x - ra.x) / len, uy = (rb.y - ra.y) / len, nx = -uy, ny = ux; // n: into the plot
  const corners = doc.plot.pts ?? [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  const edges: [Pt, Pt][] = corners.map((a, k) => [a, corners[(k + 1) % corners.length]]);
  const isRoad = (a: Pt, b: Pt) => (dist(a, ra) < 1 && dist(b, rb) < 1) || (dist(a, rb) < 1 && dist(b, ra) < 1);
  for (const [a, b] of edges) if (!isRoad(a, b)) g.add(alongSeg(a, b, 0, dist(a, b), 0, 90, 15, cw));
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

const PAVED = '#CDBFAE';
function roomFloorColor(r: DocRoom, look: { floor: string }) { return r.outdoor && r.kind !== 'pool' ? (r.kind === 'garden' && !/terrace/i.test(r.name) ? ROOM_FLOOR.garden : PAVED) : ROOM_FLOOR[r.kind] || look.floor; }

function buildFloor(g: THREE.Group, doc: PlanDoc, k: number, look: typeof LOOK.modern) {
  const f = doc.floors[k], ground = k === 0, segs = floorWalls(f);
  for (const r of f.rooms) {
    if (r.outdoor || r.walls === false) {
      // Lawns, pools and porches sit at ground level, not on the raised plinth.
      // Upstairs they are balconies and terraces: a floor slab like the rooms', open to the sky.
      if (!ground) { g.add(slab(r.pts, SLAB, r.kind === 'pool' ? mat('#4FA9DD', { roughness: 0.2, metalness: 0.1 }) : PAVED)); continue; }
      const m = slab(r.pts, r.kind === 'pool' ? 2 : 4, r.kind === 'pool' ? mat('#4FA9DD', { roughness: 0.2, metalness: 0.1 }) : roomFloorColor(r, look));
      m.position.y = -PLINTH + (r.kind === 'parking' ? 6 : 3); g.add(m);
      addTrees(g, f, r);
      continue;
    }
    // Upstairs, the stair room's floor is open over the flights coming up from below (the stair well).
    const well = !ground && r.kind === 'stairs' ? wellBelow(doc, k, r) : null;
    const m = slab(r.pts, ground ? PLINTH : SLAB, roomFloorColor(r, look), well ? [well] : []); g.add(m);
    if (r.kind === 'stairs') { const sp = roomStairs(doc, k, r); if (sp) g.add(stairMesh(sp)); }
    if (r.kind === 'bath') addTiles(g, f, r, segs, f.height - SLAB);
    if (r.kind === 'lift') { const b = bbox(r.pts); const shaft = boxAt(b.w - 20, f.height - 5, b.h - 20, mat('#7F828D', { roughness: 0.8 })); shaft.position.set(b.x + b.w / 2, (f.height - 5) / 2, b.y + b.h / 2); g.add(shaft); }
  }
  for (const q of railings(doc, k, segs)) addRailing(g, q.a, q.b);
  const H = f.height - SLAB;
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
      // The main and double doors have two leaves: a dark line where they meet.
      if (c.o.style === 'main' || c.o.style === 'double') g.add(alongSeg(s.a, s.b, (c.from + c.to) / 2 - 0.6, (c.from + c.to) / 2 + 0.6, 0, top - 1, 5.6, mat('#2A1A10')));
    }
    at = c.to;
  }
  piece(at, len + ext, 0, H);
}

// The stair well a floor needs over the stair coming up from the floor below.
function wellBelow(doc: PlanDoc, k: number, r: DocRoom): Pt[] | null {
  const rb = bounds(r.pts), below = doc.floors[k - 1]?.rooms.find(q => q.kind === 'stairs' && overlap(bounds(q.pts), rb));
  return below ? roomStairs(doc, k - 1, below)?.well ?? null : null;
}
const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

// The stair from the shared stair geometry (stairs.ts, the same one the 2D plan draws): an RCC stair, steps on a stepped
// waist slab (the space under it left open, as for an under-stair store), the half landing, and a steel handrail with
// balusters along the open edges.
function stairMesh(sp: StairPlan) {
  const g = new THREE.Group(), stone = mat('#CFC8BC'), edge = mat('#A39C90'), steel = mat('#6E737C', { metalness: 0.6, roughness: 0.35 }), WAIST = 15;
  for (const st of sp.steps) {
    const y0 = Math.max(0, st.top - sp.rise - WAIST), hh = st.top - y0;
    const b = boxAt(st.w, hh, st.h, stone); b.position.set(st.x + st.w / 2, y0 + hh / 2, st.y + st.h / 2); g.add(b);
    const n = boxAt(st.w + 0.2, 1.2, st.h + 0.2, edge); n.position.set(st.x + st.w / 2, st.top - 0.6, st.y + st.h / 2); n.receiveShadow = true; g.add(n); // the tread finish
  }
  if (sp.landing) {
    const l = sp.landing, y0 = l.top - WAIST, hh = l.top - y0;
    const b = boxAt(l.w, hh, l.h, stone); b.position.set(l.x + l.w / 2, y0 + hh / 2, l.y + l.h / 2); g.add(b);
  }
  for (const r of sp.rails) {
    const A = new THREE.Vector3(r.a.x, r.za + 90, r.a.y), B = new THREE.Vector3(r.b.x, r.zb + 90, r.b.y);
    g.add(rod(A, B, 5, steel));
    const len = dist(r.a, r.b), n = Math.max(1, Math.round(len / 30));
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = r.a.x + (r.b.x - r.a.x) * t, z = r.a.y + (r.b.y - r.a.y) * t, top = r.za + (r.zb - r.za) * t;
      const post = boxAt(2.5, 90, 2.5, steel); post.position.set(x, top + 45, z); g.add(post);
    }
  }
  return g;
}
function rod(A: THREE.Vector3, B: THREE.Vector3, thick: number, m: THREE.Material) {
  const len = A.distanceTo(B), mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.5, len), thick, thick), m);
  mesh.position.copy(A).add(B).multiplyScalar(0.5);
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), B.clone().sub(A).normalize());
  mesh.castShadow = true; return mesh;
}

// Glazed wall tiles to 7 ft round a bathroom (stopped at the door, and under the window sill).
function addTiles(g: THREE.Group, f: DocFloor, r: DocRoom, segs: WallSeg[], H: number) {
  const c = isRect(r.pts) ? roomClear(f, r, segs).rect : null;
  if (!c) return;
  const tile = mat('#D3E4EC', { roughness: 0.35 }), top = Math.min(213, H), T = 1;
  const sides: [Pt, Pt, Pt][] = [[{ x: c.x, y: c.y }, { x: c.x + c.w, y: c.y }, { x: 0, y: 1 }], [{ x: c.x + c.w, y: c.y }, { x: c.x + c.w, y: c.y + c.h }, { x: -1, y: 0 }],
    [{ x: c.x + c.w, y: c.y + c.h }, { x: c.x, y: c.y + c.h }, { x: 0, y: -1 }], [{ x: c.x, y: c.y + c.h }, { x: c.x, y: c.y }, { x: 1, y: 0 }]];
  for (const [p, q, n] of sides) {
    const a = { x: p.x + n.x * T / 2, y: p.y + n.y * T / 2 }, b = { x: q.x + n.x * T / 2, y: q.y + n.y * T / 2 }, len = dist(a, b);
    const cuts = f.openings.map(o => ({ o, pr: projectOnSegment(o, a, b) })).filter(x => x.pr.d < 40 && x.pr.t > 0 && x.pr.t < 1)
      .map(x => ({ from: x.pr.t * len - x.o.width / 2, to: x.pr.t * len + x.o.width / 2, keep: x.o.kind === 'window' ? Math.min(top, x.o.sill ?? 90) : 0 })).sort((u, v) => u.from - v.from);
    let at = 0;
    for (const cut of cuts) {
      if (cut.from > at) g.add(alongSeg(a, b, at, cut.from, 0, top, T, tile));
      if (cut.keep > 1) g.add(alongSeg(a, b, Math.max(at, cut.from), Math.min(len, cut.to), 0, cut.keep, T, tile));
      at = Math.max(at, cut.to);
    }
    if (at < len) g.add(alongSeg(a, b, at, len, 0, top, T, tile));
  }
}

function buildRoof(g: THREE.Group, doc: PlanDoc, k: number, look: typeof LOOK.modern) {
  const f = doc.floors[k], H = f.height;
  for (const r of f.rooms) {
    if (r.outdoor || r.walls === false) continue;
    // The stair carries on to the roof terrace: the roof is open over it, under a headroom (mumty) with a door to the terrace.
    const sp = r.kind === 'stairs' ? roomStairs(doc, k, r) : null;
    const m = slab(r.pts, SLAB, look.roof, sp ? [sp.well] : []); m.position.y = H; g.add(m); // the roof slab's top is the floor height
    if (sp) addHeadroom(g, r, sp, H, f.int, look);
  }
  // A parapet on the outer walls.
  for (const s of floorWalls(f)) if (s.ext) g.add(alongSeg(s.a, s.b, -s.t / 2, dist(s.a, s.b) + s.t / 2, H, 90, s.t, mat(look.wallExt)));
}

// The stair headroom on the terrace: walls 7½ ft high round the stair room with a door where the stair arrives, and a slab.
function addHeadroom(g: THREE.Group, r: DocRoom, sp: StairPlan, H: number, t: number, look: typeof LOOK.modern) {
  const HH = 230, wallMat = mat(look.wallExt), c = sp.arrival ? { x: sp.arrival.x + sp.arrival.w / 2, y: sp.arrival.y + sp.arrival.h / 2 } : null;
  let door = -1, best = Infinity;
  if (c) r.pts.forEach((a, k) => { const d = projectOnSegment(c, a, r.pts[(k + 1) % r.pts.length]).d; if (d < best) { best = d; door = k; } });
  r.pts.forEach((a, k) => {
    const b = r.pts[(k + 1) % r.pts.length], len = dist(a, b);
    if (k !== door || !c) { g.add(alongSeg(a, b, -t / 2, len + t / 2, H, HH, t, wallMat)); return; }
    const at = projectOnSegment(c, a, b).t * len, lo = Math.max(10, at - 45), hi = Math.min(len - 10, at + 45);
    g.add(alongSeg(a, b, -t / 2, lo, H, HH, t, wallMat), alongSeg(a, b, hi, len + t / 2, H, HH, t, wallMat), alongSeg(a, b, lo, hi, H + 210, HH - 210, t, wallMat));
    g.add(alongSeg(a, b, lo + 2, hi - 2, H, 208, 4, mat('#7A5A3A')));
  });
  const lid = slab(r.pts.map(p => p), SLAB, look.roof); lid.position.y = H + HH + SLAB; g.add(lid);
}

// A metal railing: posts, thin bars and a hand rail.
function addRailing(g: THREE.Group, a: Pt, b: Pt) {
  const len = dist(a, b), iron = mat('#4A4E58', { metalness: 0.5, roughness: 0.45 }), n = Math.max(1, Math.round(len / 13)), posts = Math.max(1, Math.round(len / 130));
  g.add(alongSeg(a, b, 0, len, RAILING - 5, 5, 6, iron), alongSeg(a, b, 0, len, 8, 3, 3, iron));
  for (let k = 0; k <= n; k++) { const t = 1 + (len - 2) * k / n; g.add(alongSeg(a, b, t - 0.6, t + 0.6, 8, RAILING - 10, 1.2, iron)); }
  for (let k = 0; k <= posts; k++) { const t = 2 + (len - 4) * k / posts; g.add(alongSeg(a, b, t - 2, t + 2, 0, RAILING, 4, iron)); }
}
// Pieces with no model in the kits, built from the plan's own sizes: theatre seats, the screen, counters, cubicles, gym and spa.
function builtPiece(it: DocItem, shape: string, h: number, color: string): THREE.Group | null {
  const g = local(it), add = (w: number, ht: number, d: number, x: number, y: number, z: number, c: string | THREE.Material) => { const b = boxAt(w, ht, d, c); b.position.set(x, y + ht / 2, z); g.add(b); };
  if (shape === 'seats') { const n = Math.max(1, Math.round(it.w / 55)), s = it.w / n, m = mat(color), dark = mat('#2B2D35'); for (let k = 0; k < n; k++) { const x = -it.w / 2 + (k + 0.5) * s; add(s - 10, 12, it.d - 18, x, 34, 6, m); add(s - 8, h - 38, 12, x, 38, -it.d / 2 + 7, m); add(6, 34, it.d - 26, x, 0, 2, dark); add(5, 5, it.d - 22, x - s / 2, 58, 4, dark); } add(5, 5, it.d - 22, it.w / 2, 58, 4, dark); return g; }
  if (shape === 'screen') { add(it.w, h - 60, 4, 0, 60, -it.d / 2 + 4, mat(color, { emissive: '#DDE3F2', emissiveIntensity: 0.35 })); add(it.w + 16, 8, it.d, 0, 52, 0, '#23252C'); add(it.w + 16, 8, it.d, 0, h, 0, '#23252C'); return g; }
  if (shape === 'reception') { add(it.w, h - 4, it.d - 22, 0, 0, 5, color); add(it.w + 6, 4, it.d, 0, h - 4, 0, mat('#EFE8DD', { roughness: 0.3 })); return g; }
  if (shape === 'cubicle') { const p = mat(color); add(3, h - 15, it.d, -it.w / 2 + 1.5, 15, 0, p); add(3, h - 15, it.d, it.w / 2 - 1.5, 15, 0, p); add(it.w - 8, h - 15, 3, 0, 15, it.d / 2 - 1.5, '#9FB2C2'); const w = mat('#FAFAFA', { roughness: 0.25 }); add(36, 38, 17, 0, 40, -it.d / 2 + 10, w); add(34, 40, 46, 0, 0, -it.d / 2 + 41, w); return g; }
  if (shape === 'gym') { add(it.w, 16, it.d, 0, 0, 0, color); add(it.w - 22, 2, it.d - 34, 0, 16, 12, '#22242B'); for (const s of [-1, 1]) add(5, h - 16, 5, s * (it.w / 2 - 5), 16, -it.d / 2 + 18, '#8D929E'); add(it.w - 6, 18, 6, 0, h - 18, -it.d / 2 + 18, '#22242B'); return g; }
  if (shape === 'bench') { add(it.w - 8, 10, it.d, 0, h - 10, 0, color); for (const s of [-1, 1]) add(it.w - 20, h - 10, 6, 0, 0, s * (it.d / 2 - 18), '#6B7080'); return g; }
  return null;
}

function addTrees(g: THREE.Group, f: DocFloor, r: DocRoom) {
  for (const { x, y: z, r: size } of gardenTrees(f, r)) {
    const trunk = boxAt(18, 160, 18, '#7A5B3A'); trunk.position.set(x, 80 - PLINTH, z); g.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), mat('#5E9B4E')); crown.position.set(x, 210 - PLINTH, z); crown.castShadow = true; g.add(crown);
  }
}

// What the 2D symbol shows but the model lacks: chairs round a dining table, a television on a TV unit.
function extras(it: DocItem, shape: string): { model: string; item: DocItem; h: number; lift: number }[] {
  const at = (dx: number, dy: number, rot: number, w: number, d: number): DocItem => {
    const a = it.rot * Math.PI / 180, x = it.x + dx * Math.cos(a) - dy * Math.sin(a), y = it.y + dx * Math.sin(a) + dy * Math.cos(a);
    return { ...it, id: it.id + ':' + dx + ':' + dy, x, y, rot: (it.rot + rot) % 360, w, d };
  };
  if (shape === 'dining' || shape === 'round') return chairsOf(it).map((c, k) => ({ model: 'chair', item: { ...it, ...c, id: `${it.id}:${k}`, w: CHAIR, d: CHAIR }, h: 90, lift: 0 }));
  if (shape === 'tv') return [{ model: 'televisionModern', item: at(0, 0, 0, Math.min(it.w * 0.7, 120), 18), h: 70, lift: 50 }];
  return [];
}

function block(it: DocItem, h: number, color: string) {
  const g = new THREE.Group(), m = boxAt(it.w, h, it.d, color); m.position.y = h / 2; g.add(m);
  g.position.set(it.x, 0, it.y); g.rotation.y = -it.rot * Math.PI / 180; return g;
}

// ---- The Indian kitchen, built from the plan's counter, hob and sink items ----
const SHUTTER = '#EDE6DA', GRANITE = '#2D2A29';
const steelMat = () => mat('#C3C8CE', { metalness: 0.75, roughness: 0.3 });
// Item-local placement: x along the item's width, z towards its front (the back, against the wall, is at -d/2).
function local(it: DocItem) { const g = new THREE.Group(); g.position.set(it.x, 0, it.y); g.rotation.y = -it.rot * Math.PI / 180; return g; }
function toLocal(it: DocItem, p: Pt) { const a = it.rot * Math.PI / 180, dx = p.x - it.x, dy = p.y - it.y; return { x: dx * Math.cos(a) + dy * Math.sin(a), y: -dx * Math.sin(a) + dy * Math.cos(a) }; }
const isShape = (it: DocItem, shape: string) => CATALOG_BY_ID.get(it.cat)?.shape === shape;
const hostOf = (f: DocFloor, it: DocItem) => f.items.find(c => c !== it && isShape(c, 'counter') && (() => { const q = toLocal(c, it); return Math.abs(q.x) < c.w / 2 && Math.abs(q.y) < c.d / 2; })());

// Base cabinets: a recessed plinth, laminate shutters (a seam every 60 cm, steel handles) and a 2½ cm granite top with a
// small front overhang. Heights run from y = 0.
function baseCabinet(g: THREE.Group, w: number, d: number, h: number) {
  const plinth = boxAt(w, 10, d - 8, '#5B5048'); plinth.position.set(0, 5, -4); g.add(plinth);
  const body = boxAt(w, h - 12.5, d - 2, SHUTTER); body.position.set(0, 10 + (h - 12.5) / 2, -1); g.add(body);
  const n = Math.max(1, Math.round(w / 60)), seam = mat('#B9B0A2'), steel = steelMat();
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + (k + 0.5) * w / n;
    if (k) { const s = boxAt(0.6, h - 14, 0.4, seam); s.position.set(-w / 2 + k * w / n, 10 + (h - 14) / 2, d / 2 - 1.8); g.add(s); }
    const hd = boxAt(Math.min(14, w / n * 0.4), 1.2, 1.6, steel); hd.position.set(x, h - 12, d / 2 - 1.2); g.add(hd);
  }
  const top = boxAt(w, 2.5, d + 2, mat(GRANITE, { roughness: 0.22, metalness: 0.1 })); top.position.set(0, h - 1.25, 1); g.add(top);
}

// A two-door fridge: freezer above (a third of the height), a seam between the doors, upright handles on the opening side,
// a dark kick plate at the bottom. Its back is to the wall (local -y), its doors face the room.
function fridgePiece(it: DocItem, h: number) {
  const g = local(it), body = mat('#E4E6E8', { roughness: 0.35, metalness: 0.25 }), dark = mat('#2E3136', { roughness: 0.6 }), st = steelMat();
  const kick = 6, gap = 1.2, freezer = (h - kick) / 3;
  const shell = boxAt(it.w, h - kick, it.d - 4, body); shell.position.set(0, kick + (h - kick) / 2, -2); g.add(shell);
  const plinth = boxAt(it.w - 4, kick, it.d - 10, dark); plinth.position.set(0, kick / 2, -4); g.add(plinth);
  const front = it.d / 2 - 2;
  for (const [y0, y1] of [[kick, h - freezer - gap / 2], [h - freezer + gap / 2, h]] as const) {
    const door = boxAt(it.w - 1, y1 - y0 - 0.6, 3, body); door.position.set(0, (y0 + y1) / 2, front + 1.5); g.add(door);
    const handle = boxAt(2, Math.min(30, (y1 - y0) * 0.45), 2.5, st), hy = y0 === kick ? y1 - 6 - Math.min(30, (y1 - y0) * 0.45) / 2 : y0 + 6 + Math.min(30, (y1 - y0) * 0.45) / 2;
    handle.position.set(it.w / 2 - 6, hy, front + 4.3); g.add(handle);
  }
  const seam = boxAt(it.w - 1, gap, 0.6, dark); seam.position.set(0, h - freezer, front + 0.4); g.add(seam);
  return g;
}

function kitchenPiece(it: DocItem, shape: string, h: number, f: DocFloor) {
  const g = local(it), host = shape === 'counter' ? null : hostOf(f, it), top = host ? (host.h ?? CATALOG_BY_ID.get(host.cat)?.h ?? h) : h;
  if (shape === 'counter' || !host) baseCabinet(g, it.w, it.d, top);
  if (shape === 'stove') {
    // A glass-top gas hob with its burners and pan supports.
    const glass = boxAt(it.w - 6, 1, it.d - 14, mat('#141416', { roughness: 0.15, metalness: 0.3 })); glass.position.set(0, top + 0.5, 0); g.add(glass);
    const n = it.w >= 70 ? 3 : 2, ring = mat('#3A3A3E', { metalness: 0.6, roughness: 0.4 });
    for (let k = 0; k < n; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.5, 2.2, 18), ring); b.position.set(-(it.w - 6) / 2 + (k + 0.5) * (it.w - 6) / n, top + 2, 0); b.castShadow = true; g.add(b); }
  }
  if (shape === 'sink') {
    // A steel sink set into the granite, the bowl darker, and a pillar tap behind it.
    const st = steelMat(), plate = boxAt(it.w - 8, 0.6, it.d - 20, st); plate.position.set(0, top + 0.3, 2); g.add(plate);
    const bowl = boxAt(it.w - 18, 0.7, it.d - 30, mat('#7F858C', { metalness: 0.7, roughness: 0.35 })); bowl.position.set(0, top + 0.4, 3); g.add(bowl);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 28, 12), st); pillar.position.set(0, top + 14, -it.d / 2 + 9); g.add(pillar);
    const spout = boxAt(2.5, 2.5, 16, st); spout.position.set(0, top + 27, -it.d / 2 + 16); g.add(spout);
  }
  if (shape === 'counter') {
    // Tiled splash-back and upper cabinets along the wall, left open over windows and over the hob (a chimney there).
    const gaps: [number, number][] = [], sills: { a: number; b: number; sill: number }[] = [];
    for (const o of f.openings) {
      if (o.kind !== 'window') continue;
      const q = toLocal(it, o);
      if (q.y < -it.d / 2 + 5 && q.y > -it.d / 2 - 45 && Math.abs(q.x) < it.w / 2 + o.width / 2) { gaps.push([q.x - o.width / 2 - 5, q.x + o.width / 2 + 5]); sills.push({ a: Math.max(-it.w / 2, q.x - o.width / 2 - 5), b: Math.min(it.w / 2, q.x + o.width / 2 + 5), sill: o.sill ?? 90 }); }
    }
    const hobs: number[] = [];
    for (const s of f.items) if (s !== it && isShape(s, 'stove') && hostOf(f, s) === it) { const q = toLocal(it, s); hobs.push(q.x); }
    const runs = (cuts: [number, number][]) => { const out: [number, number][] = []; let at = -it.w / 2; for (const [lo, hi] of [...cuts].sort((p, q) => p[0] - q[0])) { if (lo > at) out.push([at, Math.min(lo, it.w / 2)]); at = Math.max(at, hi); } if (at < it.w / 2) out.push([at, it.w / 2]); return out.filter(([a, b]) => b - a > 1); };
    const tile = mat('#F2EFE9', { roughness: 0.4 });
    for (const [a, b] of runs(gaps)) { const t = boxAt(b - a, 55, 1, tile); t.position.set((a + b) / 2, top + 27.5, -it.d / 2 + 0.5); g.add(t); }
    // Under a window the tiles stop at its sill.
    for (const w of sills) { const hh = Math.min(55, w.sill - top); if (hh > 2 && w.b - w.a > 1) { const t = boxAt(w.b - w.a, hh, 1, tile); t.position.set((w.a + w.b) / 2, top + hh / 2, -it.d / 2 + 0.5); g.add(t); } }
    const up = runs([...gaps, ...hobs.map(x => [x - 40, x + 40] as [number, number])]), seam = mat('#B9B0A2');
    for (const [a, b] of up) {
      if (b - a < 30) continue;
      const c = boxAt(b - a, 70, 35, SHUTTER); c.position.set((a + b) / 2, 180, -it.d / 2 + 17.5); g.add(c);
      const n = Math.max(1, Math.round((b - a) / 50));
      for (let k = 1; k < n; k++) { const s = boxAt(0.6, 68, 0.4, seam); s.position.set(a + k * (b - a) / n, 180, -it.d / 2 + 35.2); g.add(s); }
    }
    // No chimney in front of a window: the hob there vents through it.
    for (const x of hobs.filter(x => !gaps.some(([lo, hi]) => x + 38 > lo && x - 38 < hi))) {
      const hood = boxAt(76, 14, 48, steelMat()); hood.position.set(x, 162, -it.d / 2 + 24); g.add(hood);
      const duct = boxAt(26, 60, 24, steelMat()); duct.position.set(x, 199, -it.d / 2 + 13); g.add(duct);
    }
  }
  return g;
}

// Bathroom touches the models lack: a water heater (geyser) over the shower with a bucket below, a mirror over the basin.
function fixtureExtras(it: DocItem, shape: string | undefined) {
  if (shape !== 'shower' && shape !== 'basin') return null;
  const g = local(it);
  if (shape === 'shower') {
    const gy = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 52, 20), mat('#F7F7F5', { roughness: 0.4 })); gy.position.set(it.w / 2 - 22, 215, -it.d / 2 + 19); gy.castShadow = true; g.add(gy);
    const pipe = boxAt(2, 40, 2, steelMat()); pipe.position.set(it.w / 2 - 22, 170, -it.d / 2 + 6); g.add(pipe);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(15, 12, 30, 18), mat('#2F7FD1', { roughness: 0.5 })); bucket.position.set(-it.w / 2 + 20, 15, it.d / 2 - 22); bucket.castShadow = true; g.add(bucket);
  } else {
    const mirror = boxAt(Math.min(60, it.w + 10), 70, 1.5, mat('#CFE2EA', { metalness: 0.7, roughness: 0.08 })); mirror.position.set(0, 150, -it.d / 2 + 0.8); g.add(mirror);
  }
  return g;
}
