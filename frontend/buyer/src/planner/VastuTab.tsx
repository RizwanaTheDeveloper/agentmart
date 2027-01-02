import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { t } from '../i18n';
import { colors, gradients, isDarkTheme, themed } from '../theme';
import { ScoreRing } from './Charts';
import { Banner, Card, Fold, Note, kit } from './ResultKit';
import Compass from './CompassRose';
import { ZONES, ZONE_WORDS, sideFaces, type Zone } from './compass';
import type { PlanDoc } from './model';
import { cornerOf, type VastuFinding, type VastuReview } from './vastu';
import { IMPORTANCE, PROFILE_OF, READINGS, VASTU_PROFILES, cleanPrefs, type Importance, type Level, type ProfileId, type Reading, type RuleId, type VastuPrefs } from './vastu-rules';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ICON: Record<Level, React.ComponentProps<typeof Ionicons>['name']> = { preferred: 'checkmark-circle', acceptable: 'checkmark-circle-outline', less: 'alert-circle', conflict: 'close-circle' };
// The four traditional levels in everyday words.
const PLAIN: Record<Level, string> = { preferred: 'Very good', acceptable: 'Good', less: 'Could be better', conflict: 'Better to change' };
const paperOf = (l: Level) => l === 'preferred' || l === 'acceptable' ? (isDarkTheme() ? '#1D3B30' : '#E9F8F1') : l === 'less' ? (isDarkTheme() ? '#45351B' : '#FFF4DC') : colors.dangerSoft;
const WORST: Level[] = ['conflict', 'less', 'acceptable', 'preferred'];
const inkOf = (l: Level) => l === 'preferred' ? colors.emerald : l === 'acceptable' ? (isDarkTheme() ? '#A9D67B' : '#4F7D1F') : l === 'less' ? (isDarkTheme() ? '#F5C26B' : '#9A6200') : colors.danger;

// The Vastu tab of a project: the score and how it is made up, each room, what could be better, the rules, and the report.
// It only reads the design. Suggestions are texts, and changing a rule changes the review, never the rooms.
export default function VastuTab({ doc, review, prefs, edited, busy, onPrefs, onReport, onOpen, onAdjust }: {
  doc: PlanDoc; review: VastuReview; prefs?: VastuPrefs; edited: boolean; busy: boolean;
  onPrefs: (next: VastuPrefs | undefined) => void; onReport: () => void; onOpen: (mode: '2d' | '3d') => void; onAdjust: () => void;
}) {
  const [all, setAll] = useState(false);
  const bad = review.findings.filter(x => x.level === 'less' || x.level === 'conflict'), fine = review.findings.filter(x => x.level === 'preferred' || x.level === 'acceptable');
  const conflicts = bad.filter(x => x.level === 'conflict').length, corner = doc.plot.road2 ? cornerOf(doc.plot.road, doc.plot.road2, review.north) : null;
  const points = READINGS[review.reading].points, natural = PROFILE_OF[doc.source?.type ?? 'house'];
  const set = (next: VastuPrefs) => onPrefs(cleanPrefs({ ...prefs, ...next }));
  const profiles: [ProfileId, string][] = (Object.keys(VASTU_PROFILES) as ProfileId[]).map(id => [id, VASTU_PROFILES[id].label]);
  const row = (x: VastuFinding, k: number) => <Finding key={`${x.rule}-${x.room ?? x.item ?? ''}-${x.floor}-${k}`} x={x} first={k === 0} floor={doc.floors.length > 1 ? doc.floors[x.floor]?.name : undefined} />;
  return <>
    <Banner><View style={s.heroRow}><ScoreRing passed={review.score} total={100} text={String(review.score)} size={96} /><View style={s.heroText}><Text style={kit.bannerLabel}>Vastu score out of 100</Text><Text style={kit.bannerTitle}>{review.score >= 80 ? 'Very good match' : review.score >= 60 ? 'Good match' : review.score >= 40 ? 'Fair match' : 'Needs some changes'}</Text><Text style={kit.bannerText}>{edited ? 'Your edited design' : 'The generated layout'}</Text></View></View>
      <View style={s.counts}>{([['Good', fine.length, 'checkmark-circle'], ['Could be better', bad.length - conflicts, 'alert-circle'], ['Better to change', conflicts, 'close-circle']] as [string, number, 'alert-circle'][]).map(([label, n, icon]) => <View key={label} style={s.count}><View style={s.countTop}><Ionicons name={icon} size={17} color="#fff" /><Text style={s.countValue}>{n}</Text></View><Text style={s.countLabel}>{label}</Text></View>)}</View></Banner>

    <Card icon="compass-outline" k={0} title="Where your rooms are" sub="Like looking down from above, with north at the top" end={<Compass north={review.north} size={46} />}>
      <ZoneMap review={review} />
      <View style={s.keys}>{(['preferred', 'less', 'conflict'] as Level[]).map(l => <View key={l} style={s.key}><Ionicons name={ICON[l]} size={15} color={inkOf(l)} /><Text style={s.note}>{l === 'preferred' ? 'Good' : PLAIN[l]}</Text></View>)}</View>
      <Text style={s.note}>{`The plot faces ${ZONE_WORDS[sideFaces(doc.plot.road, review.north)]}`}</Text>{corner ? <Text style={s.note}>{t('{v0} corner plot', { v0: capital(ZONE_WORDS[corner]) })}</Text> : null}
      <View style={s.buttons}><Pressable accessibilityRole="button" onPress={() => onOpen('2d')} style={s.outline}><Ionicons name="grid-outline" size={17} color={colors.green} /><Text style={s.outlineText}>See it in 2D</Text></Pressable><Pressable accessibilityRole="button" onPress={() => onOpen('3d')} style={s.outline}><Ionicons name="cube-outline" size={17} color={colors.green} /><Text style={s.outlineText}>See it in 3D</Text></Pressable></View></Card>

    <Card icon="bulb-outline" k={4} title="What you can improve" sub={bad.length ? 'Tap one to read why. Nothing changes by itself.' : undefined}>
      {bad.length ? <>{(all ? bad : bad.slice(0, 4)).map(row)}
        {bad.length > 4 && <Pressable accessibilityRole="button" onPress={() => setAll(!all)} style={s.more}><Text style={s.outlineText}>{all ? 'Show fewer' : `Show all ${bad.length}`}</Text></Pressable>}</> : <View style={s.done}><Ionicons name="happy-outline" size={26} color={colors.emerald} /><Text style={[s.text, s.grow]}>All rooms are in a good place.</Text></View>}</Card>
    <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onReport} style={[s.primary, busy && { opacity: 0.6 }]}>{busy ? <ActivityIndicator color="#fff" /> : <Ionicons name="document-text-outline" size={18} color="#fff" />}<Text style={s.primaryText}>{busy ? 'Preparing the Vastu report…' : 'Generate Vastu report (PDF)'}</Text></Pressable>

    {fine.length > 0 && <Fold icon="checkmark-done-outline" k={3} title="What is already good" sub={`${fine.length} checks`}>{fine.map(row)}</Fold>}
    <Fold icon="stats-chart-outline" k={2} title="How the score is worked out" sub="Marks for every rule">
      <View style={s.tr}><Text style={[s.small, s.grow]}>Rule</Text><Text style={[s.small, s.num]}>Marks</Text><Text style={[s.small, s.num]}>Points</Text></View>
      {review.parts.map(p => <View key={p.rule} style={s.tr}><Text style={[s.text, s.grow]}>{p.label}</Text><Text style={[s.text, s.num]}>{`${Math.round(p.score * 100)}%`}</Text><Text style={[s.text, s.num]}>{`${p.counts.toFixed(1)} / ${p.of.toFixed(1)}`}</Text></View>)}
      <Text style={s.note}>{`Each rule's marks are the average of what it judged. They count by its weight, and the weights add up to 100. Points: preferred ${points.preferred}, acceptable ${points.acceptable}, less preferred ${points.less}, conflict ${points.conflict}.`}</Text></Fold>
    <Fold icon="options-outline" k={1} title="Change the Vastu rules" sub="For people who follow their own school">
      <Text style={s.note}>Schools and regions read Vastu differently. Changing these changes the score, not the rooms.</Text>
      <Text style={s.label}>Rule set</Text><Choices value={review.profile} options={profiles} onChange={id => set({ profile: id === natural ? undefined : id })} />
      <Text style={s.label}>How strictly</Text><Choices value={review.reading} options={(Object.keys(READINGS) as Reading[]).map(id => [id, READINGS[id].label])} onChange={reading => set({ reading })} />
      <Text style={s.label}>How much each rule counts</Text>
      {(Object.entries(VASTU_PROFILES[review.profile].rules) as [RuleId, { label: string }][]).map(([id, r]) => { const now = prefs?.importance?.[id] ?? 2; return <View key={id} style={s.tr}><Text style={[s.text, s.grow]}>{r.label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t(r.label)}: ${t(IMPORTANCE[now].label)}`} accessibilityHint={t('Press to change')} onPress={() => set({ importance: { ...prefs?.importance, [id]: ((now + 1) % 4) as Importance } })} style={[s.weight, now !== 2 && s.choiceOn]}><Text style={[s.small, { color: colors.green }]}>{IMPORTANCE[now].label}</Text><Ionicons name="swap-vertical" size={12} color={colors.green} /></Pressable></View>; })}
      {prefs ? <Pressable accessibilityRole="button" onPress={() => onPrefs(undefined)} style={s.more}><Text style={s.outlineText}>Back to the usual rules</Text></Pressable> : null}</Fold>

    {review.notes.length > 0 && <View style={s.info}><Ionicons name="bulb-outline" size={18} color={colors.muted} /><View style={[s.grow, { gap: 6 }]}>{review.notes.map(n => <Text key={n} style={s.note}>{n}</Text>)}</View></View>}
    <Note>Vastu is a tradition, and schools and regions differ. It is not a building approval. Strong structure, light, air and local rules come first.</Note>
    <Pressable accessibilityRole="button" onPress={onAdjust} style={[s.outline, { flex: 0 }]}><Ionicons name="create-outline" size={18} color={colors.green} /><Text style={s.outlineText}>Adjust plot & rooms</Text></Pressable>
  </>;
}

// The building seen from above in nine parts, with the rooms found in each. The colour follows the least favourable room there.
const ROWS: Zone[][] = [0, 3, 6].map(k => ZONES.slice(k, k + 3));
function ZoneMap({ review }: { review: VastuReview }) {
  return <View style={s.map}>{ROWS.map((zones, n) => <View key={n} style={s.mapRow}>{zones.map(z => {
    const seen = new Map<string, Level>();
    for (const x of review.findings) if (x.room && x.zone === z) { const had = seen.get(x.name); if (!had || WORST.indexOf(x.level) < WORST.indexOf(had)) seen.set(x.name, x.level); }
    const list = [...seen].sort((a, b) => WORST.indexOf(a[1]) - WORST.indexOf(b[1])), level = list[0]?.[1];
    return <View key={z} style={[s.cell, level && { backgroundColor: paperOf(level), borderColor: inkOf(level) + '55' }]}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={s.zone}>{capital(t(ZONE_WORDS[z]))}</Text>
      {list.slice(0, 3).map(([name, l]) => <View key={name} style={s.place}><Ionicons name={ICON[l]} size={13} color={inkOf(l)} style={{ marginTop: 2 }} /><Text numberOfLines={2} style={s.placeText}>{name}</Text></View>)}
      {list.length > 3 && <Text style={s.small}>{`+${list.length - 3}`}</Text>}</View>;
  })}</View>)}</View>;
}
// One check: the room, how good its place is, and where it is now. Pressing it shows the reason and the advice.
function Finding({ x, first, floor }: { x: VastuFinding; first: boolean; floor?: string }) {
  const [open, setOpen] = useState(false), ink = inkOf(x.level), bad = x.level === 'less' || x.level === 'conflict';
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={[s.finding, !first && s.line]}><Ionicons name={ICON[x.level]} size={24} color={ink} /><View style={[s.grow, { gap: 6 }]}>
    <View style={s.findHead}><Text style={s.label}>{x.name}</Text>{floor ? <Text style={s.small}>{floor}</Text> : null}<View style={[s.level, { backgroundColor: paperOf(x.level) }]}><Text style={[s.small, { color: ink }]}>{PLAIN[x.level]}</Text></View></View>
    {bad && x.to.length > 0 ? <View style={s.findHead}><Text style={s.text}><Text style={s.small}>Now</Text> {capital(t(ZONE_WORDS[x.zone]))}</Text><View style={s.betterRow}><Ionicons name="arrow-forward" size={14} color={colors.muted} /><Text style={[s.text, s.better]}><Text style={s.small}>Better</Text> {x.to.slice(0, 2).map(z => capital(t(ZONE_WORDS[z]))).join(', ')}</Text></View></View> : bad ? <Text style={s.text}>{x.text}</Text> : null}
    {open ? <>{bad && !x.to.length ? null : <Text style={s.text}>{x.text}</Text>}{x.advice ? <Text style={[s.text, { fontWeight: '700' }]}>{x.advice}</Text> : null}{x.swap ? <Text style={s.text}>{x.swap}</Text> : null}<Text style={s.note}>{x.why}</Text></> : null}</View><Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color={colors.muted} /></Pressable>;
}
function Choices<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <View style={s.choices}>{options.map(([id, label]) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === value }} onPress={() => onChange(id)} style={[s.choice, id === value && s.choiceOn]}><Text style={[s.text, id === value && { color: colors.green, fontWeight: '800' }]}>{label}</Text></Pressable>)}</View>;
}

const s = themed(() => StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 }, heroText: { flex: 1, minWidth: 0, gap: 3 },
  counts: { flexDirection: 'row', gap: 8 }, count: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 5, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.17)' }, countTop: { flexDirection: 'row', alignItems: 'center', gap: 5 }, countValue: { color: '#fff', fontSize: 18, fontWeight: '800' }, countLabel: { color: '#fff', fontSize: 11, lineHeight: 15, textAlign: 'center' },
  map: { gap: 6 }, mapRow: { flexDirection: 'row', gap: 6 }, cell: { flex: 1, minWidth: 0, minHeight: 84, padding: 8, gap: 4, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft }, zone: { fontSize: 11, fontWeight: '800', color: colors.muted }, place: { flexDirection: 'row', gap: 4 }, placeText: { flex: 1, minWidth: 0, fontSize: 11, lineHeight: 15, fontWeight: '700', color: colors.ink },
  keys: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 }, key: { flexDirection: 'row', alignItems: 'center', gap: 5 }, done: { flexDirection: 'row', alignItems: 'center', gap: 12 }, level: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 }, better: { fontWeight: '800', flexShrink: 1 }, betterRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink }, text: { fontSize: 13, lineHeight: 19, color: colors.ink }, note: { fontSize: 12, lineHeight: 17, color: colors.muted }, small: { fontSize: 11, fontWeight: '700', color: colors.muted },
  grow: { flex: 1, minWidth: 0 }, buttons: { flexDirection: 'row', gap: 10 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 12px 24px -12px rgba(214,58,189,0.8)' }, primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  outline: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, outlineText: { color: colors.green, fontWeight: '700', fontSize: 14 },
  finding: { flexDirection: 'row', gap: 10, paddingVertical: 8 }, line: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14 }, findHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  more: { alignItems: 'center', paddingVertical: 8 },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 8 }, num: { width: 76, textAlign: 'right' },
  weight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minWidth: 82, minHeight: 34, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, choice: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, choiceOn: { borderColor: colors.green, backgroundColor: colors.soft },
  info: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18, backgroundColor: colors.soft, backgroundImage: gradients.soft },
}));
