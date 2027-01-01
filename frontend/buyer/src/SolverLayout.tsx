// "Find a better layout": asks the OR-Tools solver on the server for a better layout of the same rooms (planner/solver/improve.ts), shows it beside the
// present one, and changes the design only when the person presses "Use this layout". Free. Hidden when the server has no solver.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { buyerApi } from './api';
import { FLOOR_NAMES } from './planner/architect';
import { buildPlan, type Plan, type PlanInput } from './planner/engine';
import { MiniPlan } from './planner/FloorPlan';
import { serverSolver, type SolverOffer } from './planner/solver/client';
import { KEPT_LAYOUT, improveLayout, type Improved } from './planner/solver/improve';
import type { Count } from './planner/solver/plan';
import { solverPlans } from './planner/solver/request';
import { confirmDiscard } from './planner/studio/PlanEditor';
import { useBuyerAuth } from './state';
import { colors, gradients, themed } from './theme';

// plan: what is shown now. solved: whether that is a layout this search found earlier.
export default function SolverLayout({ input, plan, solved, edited, onUse }: { input: PlanInput; plan: Plan; solved: boolean; edited: boolean; onUse: (solved: PlanInput['solved']) => void }) {
  const auth = useBuyerAuth(), [offer, setOffer] = useState<SolverOffer | null>(null), [busy, setBusy] = useState(false), [seconds, setSeconds] = useState(0), [preview, setPreview] = useState(100);
  const [found, setFound] = useState<{ answer: Improved; input: PlanInput } | null>(null), running = useRef<AbortController | null>(null), fits = solverPlans(input);
  useFocusEffect(useCallback(() => {
    if (!fits) return;
    let old = false;
    // Not reachable, or a server without this feature: the card stays hidden.
    void buyerApi<SolverOffer>('layout').then(o => { if (!old) setOffer(o); }, () => {});
    return () => { old = true; };
  }, [fits]));
  // Leaving the screen or changing the design ends the search: its answer would be for an older design.
  const stop = useCallback(() => { running.current?.abort(); running.current = null; setBusy(false); }, []);
  useEffect(() => stop, [input, stop]);
  useEffect(() => {
    if (!busy) return;
    const start = Date.now(), timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  if (!fits || !offer?.enabled) return null;

  async function search() {
    if (running.current) return;
    const mine = running.current = new AbortController();
    setBusy(true); setSeconds(0); setFound(null);
    await new Promise(done => setTimeout(done, 60)); // draws the waiting line first: preparing the search holds the screen for a moment
    let answer: Improved;
    try {
      const token = await auth.getToken();
      answer = mine.signal.aborted ? { ok: false, reason: 'timeout', details: [] } : await improveLayout(input, solved ? buildPlan(input) : plan, plan, serverSolver((body, signal) => buyerApi('layout', { method: 'POST', token, body, signal })), mine.signal);
    } catch { answer = { ok: false, reason: 'unavailable', details: [] }; }
    if (running.current !== mine) return; // cancelled meanwhile
    running.current = null; setBusy(false); setFound({ answer, input });
  }
  const answer = found && found.input === input ? found.answer : null;
  function use(next: PlanInput['solved']) {
    const apply = () => { setFound(null); onUse(next); };
    if (edited) confirmDiscard('Replace your edited design?', 'Your changes in the 2D editor will be replaced by this layout. The saved project changes only when you press “Save project”.', apply);
    else apply();
  }
  return <View style={s.card}>
    <View style={s.head}><View style={s.chip}><Ionicons name="grid-outline" size={20} color={colors.green} /></View><View style={s.grow}><Text accessibilityRole="header" style={s.title}>Find a better layout</Text><Text style={s.note}>Searches for better places for the same rooms on your plot. Free.</Text></View></View>
    {solved && !busy && !answer && <View style={s.box}><Text style={s.label}>You are using a layout found by this search.</Text><Pressable accessibilityRole="button" onPress={() => use(undefined)} style={s.outline}><Text style={s.outlineText}>Go back to the planner’s layout</Text></Pressable></View>}
    {busy ? <View style={s.box} accessibilityLiveRegion="polite"><View style={s.row}><ActivityIndicator color={colors.green} /><Text style={[s.label, s.grow]}>{seconds < offer.seconds ? 'Searching for a better layout…' : 'Almost done…'}</Text></View><Text style={s.note}>{`This takes about ${Math.round(offer.seconds)} seconds.`}</Text><Pressable accessibilityRole="button" onPress={stop} style={s.outline}><Text style={s.outlineText}>Cancel</Text></Pressable></View>
      : answer?.ok ? <Offer answer={answer} input={input} plan={plan} edited={edited} preview={preview} onWidth={w => setPreview(Math.max(60, Math.min(220, Math.floor((w - 10) / 2))))} onUse={() => use(answer.input.solved)} onKeep={() => setFound(null)} />
      : <>
        {answer && <View style={s.box} accessibilityLiveRegion="polite"><Text style={s.label}>Your design was not changed.</Text><Text style={s.note}>{KEPT_LAYOUT[answer.reason]}</Text>{answer.details.map(d => <Text key={d} style={s.note}>{d}</Text>)}</View>}
        {!auth.signedIn ? <Text style={s.note}>Sign in to search for a layout.</Text> : <Pressable accessibilityRole="button" onPress={() => void search()} style={s.primary}><Text style={s.primaryText}>{answer ? 'Search again' : 'Search for a layout'}</Text></Pressable>}
      </>}
  </View>;
}

function Offer({ answer, input, plan, edited, preview, onWidth, onUse, onKeep }: { answer: Extract<Improved, { ok: true }>; input: PlanInput; plan: Plan; edited: boolean; preview: number; onWidth: (w: number) => void; onUse: () => void; onKeep: () => void }) {
  const { now, next } = answer;
  return <View style={s.box} accessibilityLiveRegion="polite">
    <Text accessibilityRole="header" style={s.label}>A better layout was found</Text>
    <Text style={s.note}>Every room keeps its smallest size, a way in and its windows. Nothing changes until you choose it.</Text>
    {edited && <Text style={s.note}>Compared with the generated layout, not with your changes in the 2D editor.</Text>}
    {!now && <Text style={s.note}>Your present layout has a room that is too small or cannot be reached. This one does not.</Text>}
    <View style={s.pair} onLayout={e => onWidth(e.nativeEvent.layout.width)}><Text style={[s.label, s.half]}>Your layout</Text><Text style={[s.label, s.half]}>This layout</Text></View>
    {answer.plan.floors.map((_, k) => <View key={k} style={s.gap}>{answer.plan.floors.length > 1 && <Text style={s.note}>{FLOOR_NAMES[k]}</Text>}
      <View style={s.pair}><View style={s.half}><MiniPlan plan={plan} input={input} width={preview} floorIndex={k} /></View><View style={s.half}><MiniPlan plan={answer.plan} input={answer.input} width={preview} floorIndex={k} /></View></View></View>)}
    <Row label="Rooms in a good place" now={now?.zones} next={next.zones} />
    <Row label="Rooms of a good size" now={now?.sizes} next={next.sizes} />
    <Row label="Rooms next to the right room" now={now?.links} next={next.links} />
    <Row label="Vastu checks passed" now={now?.vastu} next={next.vastu} />
    <Pressable accessibilityRole="button" onPress={onUse} style={s.primary}><Text style={s.primaryText}>Use this layout</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={onKeep} style={s.outline}><Text style={s.outlineText}>Keep my layout</Text></Pressable>
  </View>;
}
function Row({ label, now, next }: { label: string; now?: Count; next: Count }) {
  if (!next.of) return null;
  const color = !now || next.met === now.met ? colors.ink : next.met > now.met ? colors.emerald : colors.danger;
  return <View style={s.row}><Text style={[s.note, s.grow]}>{label}</Text><Text style={[s.label, { color }]}>{now ? `${now.met}/${now.of} → ${next.met}/${next.of}` : `${next.met}/${next.of}`}</Text></View>;
}

const s = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 18, gap: 14, borderWidth: 1, borderColor: colors.line, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 }, grow: { flex: 1, minWidth: 0 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, gap: { gap: 6 }, pair: { flexDirection: 'row', gap: 10 }, half: { flex: 1, minWidth: 0, overflow: 'hidden' },
  chip: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }, box: { gap: 10, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft },
  title: { fontSize: 17, fontWeight: '800', color: colors.ink, letterSpacing: -0.2 }, label: { fontSize: 14, fontWeight: '700', color: colors.ink, flexShrink: 1 }, note: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  primary: { alignItems: 'center', justifyContent: 'center', minHeight: 50, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary }, primaryText: { color: '#fff', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  outline: { alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, outlineText: { color: colors.green, fontWeight: '700', fontSize: 14, textAlign: 'center' },
}));
