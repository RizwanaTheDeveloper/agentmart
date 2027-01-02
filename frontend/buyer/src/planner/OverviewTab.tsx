import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { colors, gradients, themed } from '../theme';
import { CHECKLIST, inr, lakh, sqftToSqm, sqftToSqyd, type Estimate, type Plan, type PlanInput } from './engine';
import { CuteHouse } from './HomeArt';
import { countOf } from './PlanParts';
import { Banner, Card, Facts, Fold, Line, Note, kit } from './ResultKit';

const r1 = (n: number) => Math.round(n * 10) / 10, sqft = (n: number) => `${Math.round(n).toLocaleString('en-IN')} sq ft`;

// The Overview tab: the whole project on one page, the steps to take before building, and every measurement for those who want it.
export default function OverviewTab({ input, plan, est, vastu, title, onToggle }: { input: PlanInput; plan: Plan; est: Estimate; vastu: number; title: string; onToggle: (key: string) => void }) {
  const done = CHECKLIST.filter(c => input.checklist?.includes(c.key)).length, next = CHECKLIST.find(c => !input.checklist?.includes(c.key)), beds = countOf(plan, 'bed');
  return <>
    <Banner><View style={s.art}><CuteHouse ink="#D63ABD" floors={input.levels} width={112} /></View>
      <View style={{ gap: 4, paddingRight: 108, minHeight: 84, justifyContent: 'center' }}><Text style={kit.bannerLabel}>Your project at a glance</Text><Text style={kit.bannerTitle}>{title}</Text>{input.city ? <Text style={kit.bannerText}>{input.city}</Text> : null}</View></Banner>
    <Facts items={[{ icon: 'wallet-outline', value: lakh(est.total), label: est.land > 0 ? 'Total with land' : 'Total cost' }, { icon: 'compass-outline', value: `${vastu} / 100`, label: 'Vastu score' },
      { icon: 'map-outline', value: sqft(plan.plotArea), label: 'Your land' }, { icon: 'home-outline', value: sqft(plan.grossBuiltUp), label: plan.floors.length > 1 ? 'Built area, all floors' : 'Built area' },
      { icon: 'layers-outline', value: String(plan.floors.length), label: plan.floors.length > 1 ? 'Floors' : 'Floor' }, beds ? { icon: 'bed-outline', value: String(beds), label: 'Bedrooms' } : { icon: 'water-outline', value: String(countOf(plan, 'bath')), label: 'Bathrooms' },
      { icon: 'navigate-outline', value: input.facing, label: 'Road side' }, { icon: 'leaf-outline', value: sqft(plan.openArea), label: 'Open space left' }]} />

    <Card icon="checkbox-outline" k={3} title="Before you build" sub="Tick each step when it is done" end={<View style={kit.pill}><Text style={kit.pillText}>{`${done} / ${CHECKLIST.length}`}</Text></View>}>
      <View style={kit.track}><View style={{ width: `${done / CHECKLIST.length * 100}%`, height: 8, borderRadius: 4, backgroundColor: colors.fill, backgroundImage: gradients.primary }} /></View>
      {CHECKLIST.map(c => { const on = !!input.checklist?.includes(c.key), now = c === next; return <Pressable key={c.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onToggle(c.key)} style={[s.step, now && s.stepNow]}>
        <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? colors.emerald : now ? colors.green : colors.muted} />
        <View style={kit.grow}>{now ? <Text style={s.next}>Do this next</Text> : null}<Text style={[kit.label, on && { textDecorationLine: 'line-through', color: colors.muted }]}>{c.label}</Text>{on ? null : <Text style={kit.note}>{c.hint}</Text>}</View></Pressable>; })}
      <Text style={kit.note}>{'Press “Save project” to keep your progress on this device.'}</Text>
    </Card>

    <Fold icon="resize-outline" k={2} title="All measurements" sub="For your architect or contractor">
      <Line label="Plot area" value={`${r1(plan.plotArea).toLocaleString('en-IN')} sq ft / ${sqftToSqyd(plan.plotArea).toFixed(1)} sq yd / ${sqftToSqm(plan.plotArea).toFixed(1)} sq m`} />
      <Line label="Buildable area (after setbacks)" value={`${r1(plan.build.w)} × ${r1(plan.build.h)} ft = ${Math.round(plan.footprint)} sq ft`} />
      <Line label="Setbacks (F / R / L / R)" value={`${r1(input.front)} / ${r1(input.rear)} / ${r1(input.left)} / ${r1(input.right)} ft`} />
      {plan.floors.map(f => <Line key={f.label} label={`${f.label} floor area`} value={`${Math.round(f.area.gross)} sq ft`} />)}
      <Line label="Gross built-up" value={`${Math.round(plan.grossBuiltUp)} sq ft`} /><Line label="Open plot area" value={`${Math.round(plan.openArea)} sq ft`} />
      <View style={kit.divider} />
      <Line label="Construction rate" value={`${inr(input.rate)} / sq ft`} /><Line label="Build budget" value={inr(est.subtotal)} /><Line label="Land" value={inr(est.land)} /><Line strong label="Total" value={inr(est.total)} />
    </Fold>
    <Note>This is a first idea for your building, not a construction drawing. An architect must check it before you build.</Note>
  </>;
}

const s = themed(() => StyleSheet.create({
  art: { position: 'absolute', right: 10, top: 14 }, step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 18, borderWidth: 1, borderColor: 'transparent' },
  stepNow: { borderColor: colors.line, backgroundColor: colors.soft, backgroundImage: gradients.soft }, next: { fontSize: 11, fontWeight: '800', color: colors.green },
}));
