import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { t } from '../i18n';
import { isDarkTheme } from '../palette';
import { colors, gradients, themed } from '../theme';
import { Donut } from './Charts';
import { emi, estimate, inr, lakh, materials, suggestedRate, timeline, type Estimate, type Plan, type PlanInput, type Quality } from './engine';
import { Banner, Bubble, Card, Fold, Line, Note, kit, tint, type Icon } from './ResultKit';

export type Loan = { pct: number; rate: number; years: number };
// One colour for each building step, checked for colour-blind readers in this order. Every step also carries its number and name.
const STEP_COLORS = () => isDarkTheme() ? ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'] : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];
const QUALITY: [Quality, string, Icon, number][] = [['economy', 'Economy', 'leaf-outline', 3], ['standard', 'Standard', 'home-outline', 0], ['premium', 'Premium', 'diamond-outline', 4]];
const MATERIAL_ICON: Record<string, Icon> = { cement: 'cube-outline', steel: 'barbell-outline', bricks: 'grid-outline', sand: 'hourglass-outline', aggregate: 'ellipse-outline' };

// The Estimate tab: the cost first, then how it adds up, what each building step costs and when, and the monthly loan payment.
export default function EstimateTab({ input, plan, est, loan, onLoan, onQuality }: { input: PlanInput; plan: Plan; est: Estimate; loan: Loan; onLoan: (next: Loan) => void; onQuality: (q: Quality) => void }) {
  const ok = est.vsBudget >= 0, time = timeline(plan), inkOf = STEP_COLORS(), most = Math.max(...est.shares.map(x => x.amount));
  const amount = Math.round(est.total * loan.pct / 100), pay = emi(amount, loan.rate, loan.years);
  return <>
    <Banner>
      <View style={{ gap: 2 }}><Text style={kit.bannerLabel}>Cost to build</Text><Text style={kit.bannerValue}>{lakh(est.subtotal)}</Text><Text style={kit.bannerText}>{`Likely between ${lakh(est.buildRange[0])} and ${lakh(est.buildRange[1])}`}</Text></View>
      {est.land > 0 && <View style={s.sum}>{([['Building', est.subtotal], ['Land', est.land], ['Total', est.total]] as [string, number][]).map(([label, n], k) => <View key={label} style={s.sumPart}>{k > 0 && <Text style={s.sign}>{k === 1 ? '+' : '='}</Text>}<View style={kit.grow}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={s.sumValue}>{lakh(n)}</Text><Text style={s.sumLabel}>{label}</Text></View></View>)}</View>}
      {input.budget > 0 && <View style={kit.verdict}><Ionicons name={ok ? 'checkmark-circle' : 'alert-circle'} size={20} color={ok ? '#187D68' : '#C2334D'} /><Text style={[kit.verdictText, { color: ok ? '#187D68' : '#C2334D' }]}>{ok ? `${lakh(est.vsBudget)} within your budget` : `${lakh(-est.vsBudget)} over your budget`}</Text></View>}
    </Banner>

    <Card icon="add-circle-outline" k={0} title="How the cost adds up">
      <Line icon="hammer-outline" k={0} label="Building work" hint={`${Math.round(est.sqft).toLocaleString('en-IN')} sq ft × ${inr(input.rate)}`} value={lakh(est.construction)} />
      {est.external > 0 && <Line icon="leaf-outline" k={3} label="Work outside the building" value={lakh(est.external)} />}
      {est.interiors > 0 && <Line icon="bulb-outline" k={4} label="Interiors" value={lakh(est.interiors)} />}
      {est.contingency > 0 && <Line icon="umbrella-outline" k={2} label="Kept aside for surprises" hint={`${input.contingency}%`} value={lakh(est.contingency)} />}
      {est.land > 0 && <Line icon="map-outline" k={1} label="Land" value={lakh(est.land)} />}
      <View style={kit.divider} /><Line strong label="Total" value={lakh(est.total)} />
    </Card>

    <Card icon="options-outline" k={1} title="Choose the quality" sub="Tap one to see the new cost">
      <View style={{ flexDirection: 'row', gap: 8 }}>{QUALITY.map(([q, label, icon, k]) => { const on = input.quality === q, rate = suggestedRate(input, q); return <Pressable key={q} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onQuality(q)} style={({ pressed }) => [s.quality, on && s.qualityOn, pressed && { opacity: 0.85 }]}>
        <Bubble icon={icon} k={k} size={38} /><Text style={[kit.label, on && s.onText]}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[s.price, on && s.onText]}>{lakh(estimate(input, plan, rate).total)}</Text><Text style={[s.rate, on && s.onText]}>{`${inr(rate)}/${t('ft')}²`}</Text>
      </Pressable>; })}</View>
    </Card>

    <Card icon="construct-outline" k={2} title="Step by step" sub="What each step costs and when it happens" end={<View style={kit.pill}><Text style={kit.pillText}>{`About ${time.months} months`}</Text></View>}>
      <View style={{ alignItems: 'center' }}><Donut slices={est.stages.map((x, k) => ({ amount: x.amount, color: inkOf[k] }))} size={168} center={lakh(est.construction)} sub="Building work" /></View>
      {est.stages.map((x, k) => { const w = time.stages[k], from = Math.floor(w.from) + 1, to = Math.max(from, Math.ceil(w.from + w.length)); return <View key={x.label} style={kit.row}><View style={[s.number, { borderColor: inkOf[k] }]}><Text style={kit.label}>{k + 1}</Text></View><View style={kit.grow}><Text style={kit.label}>{x.label}</Text><Text style={kit.note}>{from === to ? `Month ${from}` : `Month ${from}–${to}`}</Text></View><Text style={kit.label}>{lakh(x.amount)}</Text></View>; })}
    </Card>

    <Card icon="calculator-outline" k={3} title="Monthly loan payment" sub="Change the numbers to match your loan">
      <View style={s.emi}><Text style={kit.bannerLabel}>You pay every month</Text><Text style={kit.bannerValue}>{inr(pay.monthly)}</Text><Text style={kit.bannerText}>{`For ${loan.years} years`}</Text></View>
      <View style={{ flexDirection: 'row', gap: 8 }}><Num label="Loan part" value={loan.pct} suffix="%" onChange={n => onLoan({ ...loan, pct: Math.min(100, n) })} /><Num label="Interest" value={loan.rate} suffix="%" onChange={n => onLoan({ ...loan, rate: Math.min(30, n) })} /><Num label="Years" value={loan.years} onChange={n => onLoan({ ...loan, years: Math.min(40, Math.max(1, n)) })} /></View>
      <Line label="Loan from the bank" value={lakh(amount)} /><Line label="Money from you" value={lakh(est.total - amount)} /><Line label="Extra paid as interest" value={lakh(pay.interest)} />
      <Text style={kit.note}>Your bank decides the real rate, fees and loan amount.</Text>
    </Card>

    <Fold icon="list-outline" k={4} title="Cost of each work" sub="Foundation, walls, wiring, tiles and more">
      {est.shares.map(x => <View key={x.label} style={{ gap: 5 }}><View style={kit.row}><Text style={[kit.text, kit.grow]}>{x.label}</Text><Text style={kit.label}>{lakh(x.amount)}</Text></View><View style={kit.track}><View style={{ width: `${Math.max(4, x.amount / most * 100)}%`, height: 8, borderRadius: 4, backgroundColor: tint(0)[1] }} /></View></View>)}
    </Fold>
    <Fold icon="cube-outline" k={0} title="Materials you will need" sub="Cement, steel, bricks and sand">
      {materials(plan).map((m, k) => <Line key={m.key} icon={MATERIAL_ICON[m.key] ?? 'cube-outline'} k={k} label={m.label} hint={m.unit} value={m.qty.toLocaleString('en-IN')} />)}
      <Text style={kit.note}>These can change by about 15%. Your engineer gives the final list.</Text>
    </Fold>
    <Note>This is an early estimate, not a quotation. Ask 2 or 3 contractors for their prices before you decide.</Note>
  </>;
}

function Num({ label, value, suffix, onChange }: { label: string; value: number; suffix?: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  return <View style={{ flex: 1, minWidth: 0, gap: 6 }}><Text style={kit.note}>{label}</Text><View style={s.input}><TextInput accessibilityLabel={t(label)} keyboardType="decimal-pad" value={text} onChangeText={v => { const clean = v.replace(/[^\d.]/g, ''); setText(clean); onChange(Number(clean) || 0); }} style={s.inputText} />{suffix ? <Text style={kit.note}>{suffix}</Text> : null}</View></View>;
}

const s = themed(() => StyleSheet.create({
  sum: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)' }, sumPart: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }, sign: { color: '#fff', fontSize: 18, fontWeight: '800' }, sumValue: { color: '#fff', fontSize: 14.5, fontWeight: '800' }, sumLabel: { color: '#fff', fontSize: 11.5 },
  quality: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, qualityOn: { borderColor: 'transparent', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 10px 22px -12px rgba(101,52,220,0.8)' }, onText: { color: '#fff' },
  price: { fontSize: 15, fontWeight: '800', color: colors.ink }, rate: { fontSize: 11, color: colors.muted },
  number: { width: 32, height: 32, borderRadius: 16, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  emi: { alignItems: 'center', padding: 16, borderRadius: 22, backgroundColor: colors.fill, backgroundImage: gradients.primary },
  input: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, inputText: { flex: 1, minWidth: 0, paddingVertical: 0, fontSize: 16, fontWeight: '700', color: colors.ink },
}));
