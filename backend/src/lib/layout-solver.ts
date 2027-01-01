// The OR-Tools layout solver (backend/solver) for the Home Planner: checks a request, runs the solver as a separate process with a time limit that
// holds, and hands back its answer. It runs on this computer: no outside service, no keys, nothing stored. The app checks every layout again itself and
// keeps the planner's own layout whenever the answer is not a layout.
//
// Settings, all optional:
//   LAYOUT_SOLVER_ENABLED      true or false. Without it: on during development when the solver's Python is there, off in production.
//   LAYOUT_SOLVER_PYTHON       the Python that has OR-Tools. Without it: backend/solver/.python (made by setup.ps1), then the experiment's.
//   LAYOUT_SOLVER_SECONDS      time for one search, 5 to 40; 17 without it.
//   LAYOUT_SOLVER_CONCURRENCY  searches at the same time, 1 to 8; 1 without it. One search keeps up to 6 processes of 2 threads busy.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { LAYOUT_CONTRACT_VERSION, START_ROLES, type SolveRequest, type SolveResult, type SolveStart } from '../../../frontend/shared/layout-contract';
import { SOLVER_LIMITS, solverVastu } from '../../../frontend/shared/layout-solver-rules';
import { SHARED_LIFT_RULE, SHARED_ROOM_RULES } from '../../../frontend/shared/room-rules';

export type LayoutService = { enabled: () => boolean; seconds: () => number; solve: (body: unknown, signal?: AbortSignal) => Promise<SolveResult | { status: 'invalid'; problem: string }> };

// ---- Settings ----
const number = (name: string, fallback: number, low: number, high: number) => { const n = Number(process.env[name]?.trim() || fallback); return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback; };
export const solverSeconds = () => number('LAYOUT_SOLVER_SECONDS', 17, 5, 40);
const GRACE_MS = 8000; // for starting Python and writing the answer, past which the process is stopped
// The repository root, from wherever the server was started (the backend, or Seller Studio, which hosts the buyer API).
function rootFolder(): string | null {
  for (let at = process.cwd(), k = 0; k < 6; k++, at = path.dirname(at)) if (existsSync(path.join(at, 'backend', 'solver', 'solve.py'))) return at;
  return null;
}
type Files = { python: string; script: string };
export function solverFiles(): Files | null {
  const root = rootFolder();
  if (!root) return null;
  const script = path.join(root, 'backend', 'solver', 'solve.py'), own = process.env.LAYOUT_SOLVER_PYTHON?.trim(), exe = process.platform === 'win32' ? 'python.exe' : path.join('bin', 'python');
  if (own) return { python: own, script };
  const python = [path.join(root, 'backend', 'solver', '.python', exe), path.join(root, 'experiments', 'ortools-layout', '.python', exe)].find(p => existsSync(p));
  return python ? { python, script } : null;
}
export function solverOn(): boolean {
  const set = process.env.LAYOUT_SOLVER_ENABLED?.trim();
  if (set ? set !== 'true' : process.env.NODE_ENV === 'production') return false;
  return solverFiles() !== null;
}

// ---- The request ----
type Obj = Record<string, unknown>;
class Invalid extends Error {}
const no = (problem: string): never => { throw new Invalid(problem); };
const obj = (v: unknown, what: string): Obj => v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : no(what);
const list = (v: unknown, most: number, what: string): unknown[] => Array.isArray(v) && v.length <= most ? v : no(what);
const num = (v: unknown, low: number, high: number, what: string): number => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? v : no(what);
const int = (v: unknown, low: number, high: number, what: string): number => Number.isInteger(v) ? num(v, low, high, what) : no(what);
const one = <T extends string>(v: unknown, all: readonly T[], what: string): T => all.find(x => x === v) ?? no(what);
const SIDES = ['N', 'E', 'S', 'W'] as const, ZONES = ['NW', 'N', 'NE', 'W', 'C', 'E', 'SW', 'S', 'SE'] as const, ROOM_ID = /^[a-z][a-z0-9_-]{0,39}$/, FEET = SOLVER_LIMITS.plotFeet;
const TYPES = Object.keys(SHARED_ROOM_RULES) as (keyof typeof SHARED_ROOM_RULES)[];
const rect = (v: unknown, what: string) => { const r = obj(v, what); return { x: num(r.x, 0, FEET, what), y: num(r.y, 0, FEET, what), w: num(r.w, 0.1, FEET, what), h: num(r.h, 0.1, FEET, what) }; };
const zones = (v: unknown) => list(v ?? [], 9, 'zones').map(z => one(z, ZONES, 'zones'));

// Copies what the solver knows, and nothing else, out of what was sent. Throws Invalid with the part that is wrong.
function readRequest(body: unknown): { request: SolveRequest; starts: SolveStart[] } {
  const b = obj(body, 'body'), r = obj(b.request, 'request'), buildable = rect(r.buildable, 'buildable'), walls = obj(r.walls, 'walls');
  if (r.version !== LAYOUT_CONTRACT_VERSION) no('version');
  const floors = int(r.floors, 1, SOLVER_LIMITS.floors, 'floors'), ids = new Map<string, number>();
  const rooms = list(r.rooms, SOLVER_LIMITS.rooms, 'rooms').map((v): SolveRequest['rooms'][number] => {
    const q = obj(v, 'rooms'), id = typeof q.id === 'string' && ROOM_ID.test(q.id) && !ids.has(q.id) ? q.id : no('room id'), floor = int(q.floor, 0, floors - 1, 'room floor'), type = one(q.type, TYPES, 'room type'), target = obj(q.target, 'room target'), rule = SHARED_ROOM_RULES[type];
    ids.set(id, floor);
    // The name is not sent on: the solver has no use for it. The smallest sizes are never below the shared rules; one living room may be 7.5 m².
    return { id, type, name: type, floor, minWidth: num(q.minWidth, rule.width - 0.01, 60, 'room size'), minArea: num(q.minArea, (type === 'living' ? SHARED_ROOM_RULES.bedroom.area : rule.area) - 0.1, 2000, 'room size'), needsOuterWall: q.needsOuterWall === true || rule.light,
      target: { width: num(target.width, 1, FEET, 'room target'), length: num(target.length, 1, FEET, 'room target') }, zones: zones(q.zones), windowSides: list(q.windowSides ?? [], 4, 'windows').map(s => one(s, SIDES, 'windows')), ...(q.door === undefined ? {} : { door: type === 'store' ? one(q.door, ['bedroom', 'any'] as const, 'room door') : no('room door') }) };
  });
  if (!rooms.length) no('rooms');
  const room = (v: unknown, what: string) => typeof v === 'string' && ids.has(v) ? v : no(what);
  const links = list(r.links ?? [], 60, 'links').map(v => { const l = obj(v, 'links'), a = room(l.a, 'links'), z = room(l.b, 'links'); return a !== z && ids.get(a) === ids.get(z) ? { a, b: z, kind: one(l.kind, ['required', 'preferred'] as const, 'links') } : no('links'); });
  const stairs = floors > 1 ? obj(r.stairs, 'stairs') : null, lift = floors > 1 && r.lift !== undefined ? obj(r.lift, 'lift') : null;
  const request: SolveRequest = {
    version: LAYOUT_CONTRACT_VERSION, seed: int(r.seed ?? 0, 0, 2147483646, 'seed'), timeLimitMs: 0, buildable, blocked: list(r.blocked ?? [], SOLVER_LIMITS.blocked, 'blocked').map(v => rect(v, 'blocked')), roadSide: one(r.roadSide, SIDES, 'road side'), floors,
    walls: { outer: num(walls.outer, 0.3, 2, 'walls'), inner: num(walls.inner, 0.2, 1.5, 'walls') }, rooms, links, parking: { cars: int(obj(r.parking, 'parking').cars, 0, SOLVER_LIMITS.cars, 'parking') }, vastu: one(r.vastu, ['off', 'preferred', 'strict'] as const, 'vastu'),
    ...(stairs ? { stairs: { zones: zones(stairs.zones), minWidth: num(stairs.minWidth, 6, 20, 'stairs'), minArea: num(stairs.minArea, 60, 400, 'stairs') } } : {}),
    ...(lift ? { lift: { minWidth: num(lift.minWidth, SHARED_LIFT_RULE.width, 8, 'lift'), minArea: num(lift.minArea, SHARED_LIFT_RULE.area, 64, 'lift') } } : {}),
  };
  if (stairs && !request.stairs!.zones.length) no('stairs');
  const starts = list(b.starts ?? [], SOLVER_LIMITS.starts, 'starts').map((v): SolveStart => {
    const s = obj(v, 'starts'), from = obj(s.start, 'starts'), many = (k: 'halls' | 'dressing' | 'yards') => int(s[k], 0, 8, 'starts'), all = list(from.floors, floors, 'starts');
    if (all.length !== floors) no('starts');
    return { halls: many('halls'), dressing: many('dressing'), yards: many('yards'), start: { house: rect(from.house, 'starts'), floors: all.map(f => list(f, 60, 'starts').map(q => { const o = obj(q, 'starts'), role = one(o.role, START_ROLES, 'starts'); return { ...rect(o, 'starts'), role, ...(role === 'room' ? { id: room(o.id, 'starts') } : {}) }; })) } };
  });
  return { request, starts };
}
export function checkSolveBody(body: unknown): { ok: true; request: SolveRequest; starts: SolveStart[] } | { ok: false; problem: string } {
  try { return { ok: true, ...readRequest(body) }; } catch (e) { if (e instanceof Invalid) return { ok: false, problem: e.message }; throw e; }
}

// ---- The process ----
// The solver starts helpers of its own, so the whole group is stopped. Only ever used on the process started here.
function stopAll(pid: number | undefined) {
  if (!pid) return;
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => {});
  else try { process.kill(-pid, 'SIGKILL'); } catch { /* already over */ }
}
// Python gets what it needs to start, not the server's keys.
const KEPT_ENV = ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'LANG', 'LD_LIBRARY_PATH'];
const MAX_ANSWER = 1_000_000;

function runProcess(files: Files, input: string, seconds: number, signal?: AbortSignal): Promise<SolveResult> {
  return new Promise(resolve => {
    let out = '', err = '', over = false;
    const child = spawn(files.python, ['-X', 'utf8', files.script, '--time', String(seconds)], { windowsHide: true, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'], env: Object.fromEntries(KEPT_ENV.flatMap(k => process.env[k] === undefined ? [] : [[k, process.env[k]]])) as NodeJS.ProcessEnv });
    const end = (result: SolveResult, stop = false) => { if (over) return; over = true; clearTimeout(timer); signal?.removeEventListener('abort', cancel); if (stop) stopAll(child.pid); resolve(result); };
    const timer = setTimeout(() => end({ status: 'timeout' }, true), seconds * 1000 + GRACE_MS), cancel = () => end({ status: 'timeout' }, true);
    signal?.addEventListener('abort', cancel);
    if (signal?.aborted) cancel();
    child.stdout.on('data', d => { out += d; if (out.length > MAX_ANSWER) end({ status: 'error' }, true); });
    child.stderr.on('data', d => { err = (err + d).slice(-2000); });
    child.on('error', e => { console.error('Layout solver did not start:', e.message); end({ status: 'unavailable' }); });
    child.on('close', code => {
      if (over) return;
      try { end(answerOf(JSON.parse(out))); } catch { console.error(`Layout solver stopped with code ${code}:`, err.trim().split('\n').pop()?.slice(0, 200)); end({ status: 'error' }); }
    });
    child.stdin.on('error', () => {}); // the process ended first: 'close' tells how
    child.stdin.end(input);
  });
}
// The parts of the answer the contract has; the solver's own measurements stay here.
function answerOf(a: Obj): SolveResult {
  if (a.status === 'optimal' || a.status === 'feasible') return { status: a.status, relaxed: a.relaxed, ms: a.ms, footprint: a.footprint, entry: a.entry, floors: a.floors } as SolveResult;
  if (a.status === 'infeasible') return { status: 'infeasible', conflicts: (a.conflicts ?? []) as string[] };
  return { status: a.status === 'timeout' ? 'timeout' : 'error' };
}

let running = 0;
export const layoutService: LayoutService = {
  enabled: solverOn, seconds: solverSeconds,
  async solve(body, signal) {
    const files = solverOn() ? solverFiles() : null;
    if (!files) return { status: 'unavailable' };
    const read = checkSolveBody(body);
    if (!read.ok) return { status: 'invalid', problem: read.problem };
    if (running >= number('LAYOUT_SOLVER_CONCURRENCY', 1, 1, 8)) return { status: 'busy' };
    running++;
    try { return await runProcess(files, JSON.stringify({ ...read.request, rules: solverVastu(read.request.roadSide), ...(read.starts[0] ?? {}), starts: read.starts }), solverSeconds(), signal); }
    finally { running--; }
  },
};
