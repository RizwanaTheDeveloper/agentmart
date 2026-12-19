import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Screen } from '../../components';
import { useBuyer } from '../../state';
import { colors, gradients, themed } from '../../theme';
import FloorPlan from '../../planner/FloorPlan';
import { Donut, ScoreRing } from '../../planner/Charts';
import { CHECKLIST, QUALITY_RATES, buildPlan, emi, materials, timeline, defaultInput, dim, estimate, fromFeet, inr, lakh, sqftOf, sqftToSqm, sqftToSqyd, summaryText, toFeet, validate, type Facing, type Plan, type PlanInput, type Quality } from '../../planner/engine';
import Dropdown, { type Option } from '../../Dropdown';
import { MANDALS } from '../../../../shared/mandals';
import { INDIAN_STATES, districtOf, lookupPlace, matchName, offlineMatch } from '../../planner/places';
import { deleteProject, loadProjects, saveProject, type Project } from '../../planner/storage';
import type { BuyerListing } from '../../data/listings';

type View_ = { name: 'home' } | { name: 'wizard'; step: number; input: PlanInput; id?: string; edit?: boolean } | { name: 'project'; input: PlanInput; id?: string; tab: number };
const TABS = ['Plan', 'Estimate', 'Vastu', 'Overview'];
const FACINGS: Facing[] = ['North', 'East', 'South', 'West'];

// Estimated plot size from a listing: area in sq ft with a 3 : 4 frontage to depth ratio.
function plotFrom(p: BuyerListing): Partial<PlanInput> {
  const unit = (p.unit || '').toLowerCase(), sqft = unit.includes('yd') ? p.area * 9 : unit.includes('acre') ? p.area * 43560 : unit.includes('m') && !unit.includes('ft') ? p.area * 10.7639 : p.area;
  const width = Math.max(15, Math.round(Math.sqrt(sqft * 0.75))), depth = Math.max(15, Math.round(sqft / width));
  const facing = FACINGS.find(f => (p.facing || '').toLowerCase().includes(f.toLowerCase())) || 'East';
  return { name: `Home on ${p.title}`.slice(0, 60), city: p.city || '', width, depth, facing, land: Math.round(p.price) };
}

export default function Planner() {
  const [view, setView] = useState<View_>({ name: 'home' });
  const [projects, setProjects] = useState<Project[]>([]);
  const refresh = useCallback(() => { void loadProjects().then(setProjects); }, []);
  useFocusEffect(refresh);
  if (view.name === 'wizard') return <Wizard key={view.id || 'new'} editing={!!view.edit} initial={view.input} step={view.step} onBack={() => setView({ name: 'home' })} onCreate={input => setView({ name: 'project', input, id: view.id, tab: 0 })} />;
  if (view.name === 'project') return <ProjectView input={view.input} id={view.id} tab={view.tab} onTab={tab => setView({ ...view, tab })} onEdit={current => setView({ name: 'wizard', step: 0, input: current, id: view.id, edit: true })} onBack={() => { refresh(); setView({ name: 'home' }); }} onSaved={id => { setView({ ...view, id }); refresh(); }} />;
  return <Home projects={projects} onNew={input => setView({ name: 'wizard', step: 0, input: input || defaultInput() })} onOpen={p => setView({ name: 'project', input: p.input, id: p.id, tab: 0 })} onDelete={async id => { await deleteProject(id); refresh(); }} onDuplicate={async p => { await saveProject({ ...p.input, name: `${p.input.name} (copy)` }); refresh(); }} />;
}

function Home({ projects, onNew, onOpen, onDelete, onDuplicate }: { projects: Project[]; onNew: (input?: PlanInput) => void; onOpen: (p: Project) => void; onDelete: (id: string) => void; onDuplicate: (p: Project) => void }) {
  const { listings } = useBuyer();
  const plots = useMemo(() => listings.filter(p => p.type === 'Plot' && p.purpose === 'Sale').slice(0, 6), [listings]);
  return <Screen>
    <View style={st.hero}>
      <View style={st.orbA} /><View style={st.orbB} />
      <View style={st.heroBadge}><Ionicons name="sparkles" size={13} color="#fff" /><Text style={st.heroBadgeText}>NEW · HOME PLANNER</Text></View>
      <Text accessibilityRole="header" style={st.heroTitle}>Design your dream home before you build it</Text>
      <Text style={st.heroSub}>A compass-aligned layout, Vastu review and a clear budget for any plot, in a minute.</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{[['compass-outline', 'Vastu aware'], ['grid-outline', 'Floor plan'], ['wallet-outline', 'Cost estimate']].map(([icon, label]) => <View key={label} style={st.glass}><Ionicons name={icon as 'compass-outline'} size={14} color="#fff" /><Text style={st.glassText}>{label}</Text></View>)}</View>
      <Pressable accessibilityRole="button" onPress={() => onNew()} style={st.heroBtn}><Text style={st.heroBtnText}>Start a new project</Text><Ionicons name="arrow-forward" size={18} color={colors.green} /></Pressable>
    </View>
    {plots.length > 0 && <View style={{ gap: 10 }}>
      <SectionTitle icon="map-outline" title="Plan on a listed plot" />
      {plots.map(p => { const f = plotFrom(p); return <View key={p.id} style={st.card}>
        <Text style={st.cardTitle}>{p.title}</Text><Text style={st.sub}>{p.locality ? p.locality + ', ' : ''}{p.city} · {f.width} × {f.depth} ft (est.) · {f.facing}-facing</Text>
        <View style={st.rowBetween}><Text style={st.price}>{lakh(p.price)}</Text><Pressable accessibilityRole="button" onPress={() => onNew({ ...defaultInput(), ...f, plotId: p.id } as PlanInput)} style={st.smallBtn}><Text style={st.smallBtnText}>Plan on this plot</Text></Pressable></View>
      </View>; })}
    </View>}
    <View style={{ gap: 10 }}>
      <SectionTitle icon="bookmark-outline" title="Saved projects" />
      {projects.length === 0 ? <View style={st.card}><Text style={st.sub}>No saved projects yet. Create a concept and press “Save project”.</Text></View> : projects.map(p => <Pressable key={p.id} accessibilityRole="button" onPress={() => onOpen(p)} style={st.card}>
        <View style={st.rowBetween}><View style={{ flex: 1 }}><Text style={st.cardTitle}>{p.input.name}</Text><Text style={st.sub}>{p.input.city ? p.input.city + ' · ' : ''}{p.input.width} × {p.input.depth} ft · {p.input.levels} level{p.input.levels > 1 ? 's' : ''}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Duplicate ${p.input.name}`} hitSlop={10} onPress={() => onDuplicate(p)} style={{ marginRight: 14 }}><Ionicons name="copy-outline" size={20} color={colors.green} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${p.input.name}`} hitSlop={10} onPress={() => Alert.alert('Delete project?', p.input.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => onDelete(p.id) }])}><Ionicons name="trash-outline" size={20} color={colors.danger} /></Pressable></View>
      </Pressable>)}
    </View>
  </Screen>;
}

function FitNotice({ plan, onApply }: { plan: Plan; onApply?: (alt: NonNullable<Plan['alternative']>) => void }) {
  const errors = plan.issues.filter(x => x.level === 'error'), warns = plan.issues.filter(x => x.level === 'warn' && x.id !== 'alt'), note = plan.issues.find(x => x.id === 'alt');
  if (!errors.length && !warns.length) return null;
  return <View style={st.warn}><Ionicons name="alert-circle-outline" size={18} color={colors.danger} /><View style={{ flex: 1, gap: 6 }}>
    {errors.length > 0 && <Text style={[st.label, { color: colors.danger }]}>{errors.length === 1 ? 'One room does not fit' : `${errors.length} rooms or openings do not fit`}</Text>}
    {[...errors.slice(0, 3), ...warns].map(x => <Text key={x.id} style={[st.note, { color: colors.danger }]}>{x.message}</Text>)}
    {errors.length > 3 && <Text style={[st.note, { color: colors.danger }]}>…and {errors.length - 3} more. Your rooms are all kept in the drawing so you can see what is tight.</Text>}
    {note && <Text style={[st.note, { color: colors.ink, fontWeight: '700' }]}>{note.message}</Text>}
    {plan.alternative && onApply && <Pressable accessibilityRole="button" onPress={() => onApply(plan.alternative!)} style={st.smallBtn}><Text style={st.smallBtnText}>Use this alternative</Text></Pressable>}
  </View></View>;
}
function SectionTitle({ icon, title, sub }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub?: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 0 }}><View style={st.chip}><Ionicons name={icon} size={18} color={colors.green} /></View><View style={{ flex: 1, minWidth: 0 }}><Text style={st.h2}>{title}</Text>{sub ? <Text style={st.note}>{sub}</Text> : null}</View></View>;
}
function Num({ label, value, onChange, suffix, flex = 1 }: { label: string; value: number; onChange: (n: number) => void; suffix?: string; flex?: number }) {
  const [text, setText] = useState(String(value));
  return <View style={{ flex, gap: 6 }}><Text style={st.label}>{label}</Text><View style={st.inputBox}><TextInput accessibilityLabel={label} keyboardType="decimal-pad" value={text} onChangeText={v => { const clean = v.replace(/[^\d.]/g, ''); setText(clean); onChange(Number(clean) || 0); }} style={st.input} placeholderTextColor={colors.muted} />{suffix ? <Text style={st.suffix}>{suffix}</Text> : null}</View></View>;
}
function Stepper({ label, hint, value, min, max, onChange }: { label: string; hint: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return <View style={st.rowBetween}><View><Text style={st.label}>{label}</Text><Text style={st.note}>{hint}</Text></View><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Less ${label}`} onPress={() => onChange(Math.max(min, value - 1))} style={st.stepBtn}><Ionicons name="remove" size={18} color={colors.ink} /></Pressable><Text style={st.stepValue}>{value}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`More ${label}`} onPress={() => onChange(Math.min(max, value + 1))} style={st.stepBtn}><Ionicons name="add" size={18} color={colors.ink} /></Pressable></View></View>;
}
function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={st.rowBetween}><View style={{ flex: 1 }}><Text style={st.label}>{label}</Text><Text style={st.note}>{hint}</Text></View><View style={[st.switch, value && { backgroundColor: colors.green }]}><View style={[st.knob, value && { alignSelf: 'flex-end' }]} /></View></Pressable>;
}
function Segments<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  return <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{options.map(o => <Pressable key={String(o.value)} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} onPress={() => onChange(o.value)} style={[st.seg, o.value === value && st.segOn]}><Text style={[st.segText, o.value === value && { color: colors.green }]}>{o.label}</Text>{o.sub ? <Text style={st.note}>{o.sub}</Text> : null}</Pressable>)}</View>;
}

function Wizard({ initial, step: start, editing, onBack, onCreate }: { initial: PlanInput; editing: boolean; step: number; onBack: () => void; onCreate: (input: PlanInput) => void }) {
  const [i, setI] = useState<PlanInput>(initial), [step, setStep] = useState(start), [error, setError] = useState('');
  const set = <K extends keyof PlanInput>(key: K, v: PlanInput[K]) => setI(old => ({ ...old, [key]: v }));
  // State, district and mandal are linked drop-downs (the lists are in shared/mandals.ts). Typing a village looks up its
  // mandal, district and state and selects them; the person can still change any of the three afterwards.
  const lookupId = useRef(0), [locating, setLocating] = useState(false), [locationNote, setLocationNote] = useState('');
  const [search, setSearch] = useState('');
  const states = INDIAN_STATES, listed = !!MANDALS[i.state || ''], districts = i.state && MANDALS[i.state] ? Object.keys(MANDALS[i.state]) : [], mandals = i.state && i.city && MANDALS[i.state]?.[i.city] ? MANDALS[i.state][i.city] : [];
  // A value from the lookup (or an older project) that is not in the lists is still shown, as an extra choice.
  const choices = (list: string[], current: string | undefined, none: string): Option[] => [{ label: none, value: '' }, ...(current && !list.includes(current) ? [current, ...list] : list).map(x => ({ label: x, value: x }))];
  // States without a district and mandal list: the person types them.
  const typedField = (label: string, value: string, onChange: (v: string) => void) => <View key={label} style={{ flex: 1, flexBasis: 140, minWidth: 0, gap: 3 }}><Text style={st.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={label} style={st.placeField} placeholderTextColor={colors.muted} /></View>;
  const pickState = (v: string) => setI(old => ({ ...old, state: v, city: '', mandal: '' }));
  const pickDistrict = (v: string) => setI(old => ({ ...old, city: v, mandal: '' }));
  const typeVillage = (v: string) => {
    lookupId.current += 1; set('village', v); setLocationNote('');
    // A name that is exactly one mandal in the list fills in at once, without the internet.
    const local = offlineMatch(MANDALS, v);
    if (local) { setLocating(false); setSearch(''); setI(old => ({ ...old, village: v, state: local.state, city: local.district, mandal: local.mandal })); return; }
    setLocating(v.trim().length >= 3); setSearch(v);
  };
  useEffect(() => {
    if (search.trim().length < 3) return;
    const id = lookupId.current, controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await lookupPlace(search, controller.signal, Object.keys(MANDALS));
        if (id !== lookupId.current) return;
        if (!found) { setLocationNote('Could not find this place. Choose the state, district and mandal yourself.'); return; }
        setLocationNote('');
        const state = matchName(INDIAN_STATES, found.state) || found.state;
        const district = districtOf(MANDALS[state] || {}, found.mandal) || matchName(Object.keys(MANDALS[state] || {}), found.district || '') || found.district || '';
        const mandal = (MANDALS[state]?.[district] && matchName(MANDALS[state][district], found.mandal)) || found.mandal;
        setI(old => ({ ...old, state, city: district, mandal }));
      } catch { if (id === lookupId.current) setLocationNote('Could not look up the place. Choose the state, district and mandal yourself.'); }
      finally { if (id === lookupId.current) setLocating(false); }
    }, 800);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search]);
  const unitSuffix = i.unit === 'ft' ? 'ft' : 'm', shown = (ft: number) => Math.round(fromFeet(ft, i.unit) * 10) / 10;
  const dimension = (label: string, key: 'width' | 'depth' | 'front' | 'rear' | 'left' | 'right') => <Num key={`${key}-${i.unit}`} label={label} value={shown(i[key])} suffix={unitSuffix} onChange={n => set(key, toFeet(n, i.unit))} />;
  const next = () => {
    if (step === 0) { const problem = validate(i); if (problem) { setError(problem); return; } }
    setError(''); if (step < 2) setStep(step + 1); else onCreate(i);
  };
  const plan = useMemo(() => validate(i) ? null : buildPlan(i), [i]);
  const est = plan ? estimate(i, plan) : null;
  const pickQuality = (q: Quality) => setI(old => ({ ...old, quality: q, rate: QUALITY_RATES[q] }));
  return <Screen>
    <View style={st.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={step === 0 ? onBack : () => setStep(step - 1)} style={st.iconBtn}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><View><Text accessibilityRole="header" style={st.h1}>{editing ? 'Edit project' : 'New home project'}</Text><Text style={st.sub}>A home, thoughtfully planned</Text></View></View>
    <View style={{ gap: 8 }}><View style={st.progressRow}>{['Plot', 'Spaces', 'Budget'].map((label, k) => <View key={label} style={{ flex: 1, gap: 6 }}><View style={[st.progress, k <= step && { backgroundColor: colors.green, backgroundImage: gradients.primary }]} /><Text style={[st.stepLabel, k === step && { color: colors.green, fontWeight: '800' }]}>{k + 1}. {label}</Text></View>)}</View></View>
    {step === 0 && <>
      <View style={st.card}>
        <SectionTitle icon="location-outline" title="Start with your plot" sub="Tell us what you are building on." />
        <View style={{ gap: 6 }}><Text style={st.label}>Project name</Text><TextInput accessibilityLabel="Project name" value={i.name} onChangeText={v => set('name', v)} style={st.inputBox2} placeholderTextColor={colors.muted} /></View>
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Dropdown title="State" labelStyle={{ ...st.label, marginBottom: 3 }} searchable options={choices(states, i.state, 'Select state')} value={i.state || ''} onChange={pickState} />
          {i.state && !listed ? typedField("District", i.city, v => set("city", v)) : <Dropdown title="District" labelStyle={{ ...st.label, marginBottom: 3 }} searchable options={choices(districts, i.city, 'Select district')} value={i.city || ''} onChange={pickDistrict} />}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          {i.state && !listed ? typedField("Mandal / taluk", i.mandal || "", v => set("mandal", v)) : <Dropdown title="Mandal" labelStyle={{ ...st.label, marginBottom: 3 }} searchable options={choices(mandals, i.mandal, 'Select mandal')} value={i.mandal || ''} onChange={v => set('mandal', v)} />}
          <View style={{ flex: 1, flexBasis: 140, minWidth: 0, gap: 3 }}><Text style={st.label}>Village / town</Text><TextInput accessibilityLabel="Village or town" value={i.village || ''} onChangeText={typeVillage} placeholder="e.g. Mangalagiri" style={st.placeField} placeholderTextColor={colors.muted} /></View>
          </View>
          {(locating || !!locationNote) && <Text style={st.note}>{locating ? 'Finding mandal, city and state…' : locationNote}</Text>}
        </View>
        <View style={st.rowBetween}><Text style={st.label}>Plot measurements</Text><Segments value={i.unit} options={[{ value: 'ft', label: 'Feet' }, { value: 'm', label: 'Metres' }]} onChange={v => set('unit', v)} /></View>
        <View style={{ flexDirection: 'row', gap: 12 }}>{dimension('Frontage width', 'width')}{dimension('Plot depth', 'depth')}</View>
        <View style={st.areaBox}><Ionicons name="expand-outline" size={22} color={colors.green} /><View style={{ flex: 1 }}><Text style={st.areaMain}>{(Math.round(i.width * i.depth * 10) / 10).toLocaleString('en-IN')} sq ft</Text><Text style={st.note}>Plot area = frontage × depth</Text></View><View><Text style={st.note}>{sqftToSqyd(i.width * i.depth).toFixed(1)} sq yd</Text><Text style={st.note}>{sqftToSqm(i.width * i.depth).toFixed(1)} sq m</Text></View></View>
        <View style={{ gap: 8 }}><Text style={st.label}>Road / plot facing</Text><View style={{ flexDirection: 'row', gap: 8 }}>{FACINGS.map(f => <Pressable key={f} accessibilityRole="button" accessibilityState={{ selected: i.facing === f }} onPress={() => set('facing', f)} style={[st.facing, i.facing === f && st.facingOn]}><Ionicons name={f === 'North' ? 'arrow-up' : f === 'South' ? 'arrow-down' : f === 'East' ? 'arrow-forward' : 'arrow-back'} size={18} color={i.facing === f ? '#fff' : colors.green} /><Text style={[st.facingText, i.facing === f && { color: '#fff' }]}>{f}</Text></Pressable>)}</View><Text style={st.note}>Width is the frontage. Depth runs from the road to the rear.</Text></View>
      </View>
      <View style={st.card}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Text style={st.h2}>Open margins / setbacks</Text><View style={st.pill}><Text style={st.pillText}>User inputs</Text></View></View><Text style={st.sub}>Enter site-specific margins; these are not local approval rules.</Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>{dimension('Front', 'front')}{dimension('Rear', 'rear')}</View><View style={{ flexDirection: 'row', gap: 12 }}>{dimension('Left', 'left')}{dimension('Right', 'right')}</View>
      </View>
      <View style={st.infoBox}><Ionicons name="compass-outline" size={20} color={colors.green} /><View style={{ flex: 1 }}><Text style={st.label}>Vastu checks are required</Text><Text style={st.note}>Room positions follow the compass, whatever the road facing.</Text></View></View>
    </>}
    {step === 1 && <>
      <View style={st.card}>
        <SectionTitle icon="bed-outline" title="Make room for your life" sub="Choose rooms and levels for your concept." />
        <Text style={st.label}>Number of levels</Text><Segments value={i.levels} options={[{ value: 1, label: 'Ground', sub: '1 level' }, { value: 2, label: 'G + 1', sub: '2 levels' }, { value: 3, label: 'G + 2', sub: '3 levels' }]} onChange={v => set('levels', v as 1 | 2 | 3)} />
        <Stepper label="Bedrooms" hint="Per floor" value={i.bedrooms} min={1} max={4} onChange={v => set('bedrooms', v)} /><Stepper label="Bathrooms" hint="Per floor" value={i.bathrooms} min={1} max={4} onChange={v => set('bathrooms', v)} />
      </View>
      <View style={st.card}>
        <SectionTitle icon="star-outline" title="Everyday essentials" />
        <Toggle label="Car parking" hint="Outdoor bay; needs a 15 ft front margin" value={i.parking} onChange={v => set('parking', v)} />
        <Toggle label="Pooja room / corner" hint="North-east placement required" value={i.pooja} onChange={v => set('pooja', v)} />
      </View>
      <View style={st.card}>
        <SectionTitle icon="color-palette-outline" title="Choose a layout style" /><Segments value={i.style} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'open', label: 'Open living' }]} onChange={v => set('style', v)} />
        <Text style={st.note}>Room positions stay aligned to Vastu directions. Partition proportions change between the two concepts.</Text>
      </View>
      {plan && <FitNotice plan={plan} onApply={alt => setI(old => ({ ...old, bedrooms: alt.bedrooms, bathrooms: alt.bathrooms, utility: alt.utility, parking: alt.parking }))} />}
      <View style={st.infoBox}><Ionicons name="shield-checkmark-outline" size={20} color={colors.green} /><View style={{ flex: 1 }}><Text style={st.label}>Vastu checks are required</Text><Text style={st.note}>NE pooja · SE kitchen · SW master bedroom. Checks cover the listed traditional placement rules. An architect must review the full design before construction.</Text></View></View>
    </>}
    {step === 2 && <>
      <View style={st.card}>
        <SectionTitle icon="wallet-outline" title="Plan a comfortable budget" sub="Edit every rate to match your assumptions." />
        <Text style={st.label}>Construction quality</Text>
        <Segments value={i.quality} options={(['economy', 'standard', 'premium'] as Quality[]).map(q => ({ value: q, label: q[0].toUpperCase() + q.slice(1), sub: `${inr(QUALITY_RATES[q])}/ft²` }))} onChange={pickQuality} />
        <Text style={st.note}>Illustrative rates • editable, not live quotations</Text>
        <Num key={`rate-${i.quality}`} label="Construction rate / sq ft" value={i.rate} suffix="₹ / ft²" onChange={n => set('rate', n)} />
        <View style={{ flexDirection: 'row', gap: 12 }}><Num label="Land cost" value={i.land} suffix="₹" onChange={n => set('land', n)} /><Num label="External works" value={i.external} suffix="₹" onChange={n => set('external', n)} /></View>
        <View style={{ flexDirection: 'row', gap: 12 }}><Num label="Interiors allowance" value={i.interiors} suffix="₹" onChange={n => set('interiors', n)} /><Num label="Contingency" value={i.contingency} suffix="%" onChange={n => set('contingency', n)} /></View>
        <Num label="Your total budget" value={i.budget} suffix="₹" onChange={n => set('budget', n)} /><Text style={st.note}>Include your land cost if it is entered above.</Text>
      </View>
      {est && <View style={st.dark}><View style={{ flex: 1 }}><Text style={st.darkLabel}>Indicative total budget</Text><Text style={st.darkValue}>{lakh(est.total)}</Text><Text style={st.darkNote}>{est.sqft} sq ft gross built-up · {inr(i.rate)} / sq ft · {i.levels} level{i.levels > 1 ? 's' : ''}</Text></View><Ionicons name="calculator-outline" size={34} color="#fff" /></View>}
      <View style={st.infoBox}><Ionicons name="document-text-outline" size={20} color={colors.green} /><Text style={[st.note, { flex: 1 }]}>The estimate uses gross footprint × levels × your rate, then adds external works, interiors and contingency. Land is separate. Verify labour, material, approvals and tax scope with your contractor.</Text></View>
    </>}
    {!!error && <Text style={st.error}>{error}</Text>}
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Pressable accessibilityRole="button" onPress={step === 0 ? onBack : () => setStep(step - 1)} style={st.outline}><Text style={st.outlineText}>{step === 0 ? 'Cancel' : 'Back'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={next} style={[st.primary, { flex: 2, marginTop: 0 }]}><Text style={st.primaryText}>{step === 2 ? 'Create Vastu concept' : 'Continue'}</Text><Ionicons name={step === 2 ? 'sparkles-outline' : 'arrow-forward'} size={18} color="#fff" /></Pressable>
    </View>
  </Screen>;
}

function ProjectView({ input: initial, id, tab, onTab, onEdit, onBack, onSaved }: { input: PlanInput; id?: string; tab: number; onTab: (t: number) => void; onEdit: (input: PlanInput) => void; onBack: () => void; onSaved: (id: string) => void }) {
  const [input, setInput] = useState(initial), [floorIndex, setFloor] = useState(0), [saved, setSaved] = useState(!!id), [message, setMessage] = useState(''), [loan, setLoan] = useState({ pct: 70, rate: 9, years: 20 });
  const plan = useMemo(() => buildPlan(input), [input]);
  const est = useMemo(() => estimate(input, plan), [input, plan]);
  const passed = plan.checks.filter(c => c.status === 'pass').length, applicable = plan.checks.filter(c => c.status !== 'na').length, failed = plan.checks.filter(c => c.status === 'fail').length, warned = plan.checks.filter(c => c.status === 'warn').length, allPass = failed + warned === 0;
  const floor = plan.floors[Math.min(floorIndex, plan.floors.length - 1)];
  async function save() { const p = await saveProject(input, id); setSaved(true); setMessage('Project saved on this device.'); onSaved(p.id); }
  async function share() { try { await Share.share({ message: summaryText(input, plan, est) }); } catch { setMessage('Sharing is not available on this device.'); } }
  const quality = (q: Quality) => { setInput(old => ({ ...old, quality: q, rate: QUALITY_RATES[q] })); setSaved(false); };
  const tl = useMemo(() => timeline(plan), [plan]), mats = useMemo(() => materials(plan), [plan]);
  const loanAmount = Math.round(est.total * loan.pct / 100), pay = emi(loanAmount, loan.rate, loan.years);
  const toggleStep = (key: string) => { setInput(old => { const done = old.checklist || []; return { ...old, checklist: done.includes(key) ? done.filter(k => k !== key) : [...done, key] }; }); setSaved(false); };
  const maxShare = Math.max(...est.shares.map(s => s.amount));
  return <View style={{ flex: 1 }}><Screen>
    <View style={st.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={st.iconBtn}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <View style={{ flex: 1 }}><Text accessibilityRole="header" numberOfLines={1} style={st.h1}>{input.name}</Text><Text style={st.sub}>{input.city ? input.city + ' · ' : ''}{input.width} × {input.depth} ft</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Edit plot and rooms" onPress={() => onEdit(input)} style={st.iconBtn}><Ionicons name="create-outline" size={20} color={colors.ink} /></Pressable></View>
    <View style={st.tabs}>{TABS.map((label, k) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => onTab(k)} style={[st.tab, tab === k && st.tabOn]}><Ionicons name={(['grid-outline', 'wallet-outline', 'compass-outline', 'document-text-outline'] as const)[k]} size={15} color={tab === k ? '#fff' : colors.muted} /><Text style={[st.tabText, tab === k && { color: '#fff', fontWeight: '800' }]}>{label}</Text></Pressable>)}</View>

    {tab === 0 && <>
      <View style={st.hero}><View style={st.orbA} /><View style={st.orbB} /><View style={st.heroBadge}><Ionicons name={allPass ? 'shield-checkmark' : 'alert-circle'} size={13} color="#fff" /><Text style={st.heroBadgeText}>{allPass ? 'VASTU CHECKS PASSED' : 'VASTU REVIEW NEEDED'}</Text></View><Text style={st.heroTitle}>{input.levels === 1 ? 'Ground floor' : 'G + ' + (input.levels - 1)} · {input.bedrooms} BHK concept</Text><Text style={st.heroSub}>{input.facing}-facing · {Math.round(plan.footprint).toLocaleString('en-IN')} sq ft per level · {lakh(est.total)} all-in</Text></View>
      <View style={{ flexDirection: 'row', gap: 10 }}>{[[Math.round(plan.plotArea).toLocaleString('en-IN'), 'Plot area', 'sq ft'], [Math.round(plan.footprint).toLocaleString('en-IN'), 'Buildable / level', 'sq ft'], [Math.round(plan.grossBuiltUp).toLocaleString('en-IN'), 'Built-up, all levels', 'sq ft']].map(([v, l, u]) => <View key={l} style={st.stat}><Text style={st.statValue}>{v}</Text><Text style={st.note}>{l}</Text><Text style={st.note}>{u}</Text></View>)}</View>
      {plan.floors.length > 1 && <View style={{ flexDirection: 'row', gap: 8 }}>{plan.floors.map((f, k) => <Pressable key={f.label} accessibilityRole="button" onPress={() => setFloor(k)} style={[st.seg, floorIndex === k && st.segOn]}><Text style={[st.segText, floorIndex === k && { color: colors.green }]}>{f.label}</Text></Pressable>)}</View>}
      <View style={st.card}><FloorPlan plan={plan} input={input} floor={floor} /><Text style={st.note}>{`${floor.label}: ${Math.round(floor.area.gross)} sq ft gross = ${Math.round(floor.area.usable)} rooms + ${Math.round(floor.area.circulation)} circulation + ${Math.round(floor.area.walls)} walls`}</Text><Text style={st.note}>Compass-aligned concept · not a construction drawing</Text></View>
      <Segments value={input.style} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'open', label: 'Open living' }]} onChange={v => { setInput(old => ({ ...old, style: v })); setSaved(false); }} />
      <FitNotice plan={plan} onApply={alt => { setInput(old => ({ ...old, bedrooms: alt.bedrooms, bathrooms: alt.bathrooms, utility: alt.utility, parking: alt.parking })); setSaved(false); }} />
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="apps-outline" title="Spaces in this plan" /><Text style={st.note}>Clear size inside walls</Text></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{floor.rooms.filter(r => r.kind !== 'open').map(r => <View key={r.id} style={st.space}><Text style={st.label}>{r.name}</Text><Text style={st.note}>{dim(r.inner.w, r.inner.h)} · {sqftOf(r.inner.w, r.inner.h)}</Text></View>)}</View></View>
      <View style={st.infoBox}><Ionicons name="information-circle-outline" size={18} color={colors.muted} /><Text style={[st.note, { flex: 1 }]}>Checks cover the listed traditional placement rules. An architect must review the full design before construction.</Text></View>
    </>}

    {tab === 1 && <>
      <View style={st.hero}><View style={st.orbA} /><View style={st.orbB} /><View style={{ gap: 4 }}><Text style={st.darkLabel}>HOME CONSTRUCTION BUDGET</Text><Text style={st.darkValue}>{lakh(est.subtotal)}</Text><Text style={st.darkNote}>Planning range {lakh(est.buildRange[0])} – {lakh(est.buildRange[1])}</Text><Text style={st.darkNote}>Illustrative ±12% range · land excluded</Text></View></View>
      <View style={{ flexDirection: 'row', gap: 10 }}>{[[String(Math.round(est.sqft)), 'Gross built-up ft²'], [inr(input.rate), 'Rate / sq ft'], [`${input.contingency}%`, 'Contingency']].map(([v, l]) => <View key={l} style={st.stat}><Text style={st.statValue}>{v}</Text><Text style={st.note}>{l}</Text></View>)}</View>
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="pie-chart-outline" title="Where your money goes" /><View style={st.pill}><Text style={st.pillText}>Illustrative</Text></View></View><View style={{ alignItems: 'center' }}><Donut slices={est.shares} center={lakh(est.construction)} sub="construction" /></View>
        {est.shares.map(s => <View key={s.label} style={{ gap: 4 }}><View style={st.rowBetween}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}><View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: s.color }} /><Text style={st.label}>{s.label} <Text style={st.note}>{s.pct}%</Text></Text></View><Text style={st.label}>{inr(s.amount)}</Text></View><View style={st.bar}><View style={{ width: `${Math.max(4, s.amount / maxShare * 100)}%`, height: 4, borderRadius: 2, backgroundColor: s.color }} /></View></View>)}
        <View style={st.divider} />
        {([['Construction', est.construction], ['External works', est.external], ['Interiors allowance', est.interiors], [`Contingency (${input.contingency}%)`, est.contingency], ['Build subtotal', est.subtotal], ['Land cost', est.land]] as [string, number][]).map(([l, v]) => <View key={l} style={st.rowBetween}><Text style={st.sub}>{l}</Text><Text style={st.label}>{inr(v)}</Text></View>)}
        <View style={st.divider} /><View style={st.rowBetween}><Text style={st.h2}>Land + home total</Text><Text style={[st.h2, { color: colors.green }]}>{lakh(est.total)}</Text></View></View>
      <View style={[st.infoBox, { backgroundColor: est.vsBudget >= 0 ? '#E7F6EF' : colors.dangerSoft }]}><Ionicons name={est.vsBudget >= 0 ? 'checkmark' : 'alert-circle-outline'} size={18} color={est.vsBudget >= 0 ? colors.emerald : colors.danger} /><View style={{ flex: 1 }}><Text style={[st.label, { color: est.vsBudget >= 0 ? colors.emerald : colors.danger }]}>{est.vsBudget >= 0 ? `${lakh(est.vsBudget)} within your budget` : `${lakh(-est.vsBudget)} over your budget`}</Text><Text style={st.note}>Your budget: {inr(input.budget)}. The difference is a planning buffer, not a guaranteed saving.</Text></View></View>
      <View style={st.rowBetween}><SectionTitle icon="layers-outline" title="Compare quality options" /></View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{(['economy', 'standard', 'premium'] as Quality[]).map(q => { const e = estimate(input, plan, QUALITY_RATES[q]); return <Pressable key={q} accessibilityRole="button" accessibilityState={{ selected: input.quality === q }} onPress={() => quality(q)} style={[st.seg, { flex: 1, alignItems: 'center' }, input.quality === q && st.segOn]}><Text style={st.note}>{q[0].toUpperCase() + q.slice(1)}</Text><Text style={st.statValue}>{lakh(e.total)}</Text><Text style={st.note}>{inr(QUALITY_RATES[q])}/ft²</Text></Pressable>; })}</View>
      <Text style={st.note}>Illustrative rates • editable, not live quotations. Totals include land and the allowances you entered. Select an option to recalculate this draft.</Text>
      <View style={st.card}><SectionTitle icon="construct-outline" title="Indicative work stages" />{est.stages.map((s, k) => <View key={s.label} style={st.rowBetween}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}><View style={st.stageNo}><Text style={st.note}>{String(k + 1).padStart(2, '0')}</Text></View><Text style={[st.label, { flex: 1 }]}>{s.label}</Text></View><Text style={st.label}>{lakh(s.amount)}</Text></View>)}<Text style={st.note}>Illustrative planning allocation; the contract determines actual payments, tax and work scope.</Text></View>
      <View style={st.card}><SectionTitle icon="calculator-outline" title="Home loan EMI" sub="Estimate your monthly instalment" />
        <View style={{ flexDirection: 'row', gap: 10 }}><Num label="Loan (% of total)" value={loan.pct} suffix="%" onChange={n => setLoan(o => ({ ...o, pct: Math.min(100, n) }))} /><Num label="Interest / year" value={loan.rate} suffix="%" onChange={n => setLoan(o => ({ ...o, rate: Math.min(30, n) }))} /><Num label="Years" value={loan.years} onChange={n => setLoan(o => ({ ...o, years: Math.min(40, Math.max(1, n)) }))} /></View>
        <View style={st.emiBox}><Text style={st.darkLabel}>MONTHLY EMI</Text><Text style={st.darkValue}>{inr(pay.monthly)}</Text><Text style={st.darkNote}>Loan {lakh(loanAmount)} · {loan.years} yr at {loan.rate}%</Text></View>
        {([['Total interest', pay.interest], ['Total payable', pay.payable], ['Your own funds', est.total - loanAmount]] as [string, number][]).map(([l, v]) => <View key={l} style={st.rowBetween}><Text style={st.sub}>{l}</Text><Text style={st.label}>{inr(v)}</Text></View>)}
        <Text style={st.note}>Reducing-balance estimate. Actual rate, fees and eligibility depend on your lender.</Text></View>
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="time-outline" title="Build timeline" /><View style={st.pill}><Text style={st.pillText}>About {tl.months} months</Text></View></View>
        {tl.stages.map(s => <View key={s.label} style={{ gap: 5 }}><View style={st.rowBetween}><Text style={[st.label, { flex: 1 }]}>{s.label}</Text><Text style={st.note}>Month {Math.floor(s.from) + 1}–{Math.max(Math.floor(s.from) + 1, Math.ceil(s.from + s.length))}</Text></View><View style={st.bar}><View style={{ marginLeft: `${s.from / tl.months * 100}%`, width: `${s.length / tl.months * 100}%`, height: '100%', borderRadius: 4, backgroundColor: colors.green }} /></View></View>)}
        <Text style={st.note}>Indicative only. Weather, approvals, labour and material supply change real timelines.</Text></View>
      <View style={st.card}><SectionTitle icon="cube-outline" title="Material estimate" sub="Rule-of-thumb quantities for the structure" />
        {mats.map(m => <View key={m.key} style={st.rowBetween}><Text style={st.sub}>{m.label}</Text><Text style={st.label}>{m.qty.toLocaleString('en-IN')} <Text style={st.note}>{m.unit}</Text></Text></View>)}
        <Text style={st.note}>Approximate (±15%) for {Math.round(plan.grossBuiltUp)} sq ft of RCC construction. Your engineer’s bill of quantities is the final word.</Text></View>
    </>}

    {tab === 2 && <>
      <View style={st.hero}><View style={st.orbA} /><View style={st.orbB} /><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><ScoreRing passed={passed} total={applicable} /><View style={{ flex: 1, gap: 4 }}><Text style={st.darkLabel}>VASTU PLACEMENT REVIEW</Text><Text style={[st.darkValue, { fontSize: 20 }]}>{allPass ? 'Selected checks passed' : failed ? `${failed} check${failed > 1 ? 's' : ''} failed` : `${warned} check${warned > 1 ? 's' : ''} to review`}</Text><Text style={st.darkNote}>{`${passed} passed · ${warned} review · ${failed} failed · ${plan.checks.length - applicable} not applicable`}</Text></View></View></View>
      <View style={st.rowBetween}><Text style={st.h2}>Vastu placement review</Text><View style={st.pill}><Text style={st.pillText}>{plan.floors.length > 1 ? `${plan.floors.length} levels` : 'Ground'}</Text></View></View>
      <View style={st.card}>{plan.checks.map((c, k) => <View key={c.id} style={[{ flexDirection: 'row', gap: 10, paddingVertical: 10 }, k > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
        <Ionicons name={c.status === 'pass' ? 'checkmark-circle' : c.status === 'fail' ? 'close-circle' : c.status === 'warn' ? 'alert-circle' : 'remove-circle-outline'} size={18} color={c.status === 'pass' ? colors.emerald : c.status === 'fail' ? colors.danger : c.status === 'warn' ? '#D98E04' : colors.muted} />
        <View style={{ flex: 1, gap: 3 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><Text style={st.label}>{c.title}</Text><View style={st.pill}><Text style={st.pillText}>{c.tag}</Text></View><View style={[st.pill, { backgroundColor: c.status === 'pass' ? '#E7F6EF' : c.status === 'fail' ? colors.dangerSoft : c.status === 'warn' ? '#FFF1D6' : colors.soft }]}><Text style={[st.pillText, { color: c.status === 'pass' ? colors.emerald : c.status === 'fail' ? colors.danger : c.status === 'warn' ? '#9A6200' : colors.muted }]}>{{ pass: 'Passed', fail: 'Failed', warn: 'Review', na: 'Not applicable' }[c.status]}</Text></View></View><Text style={st.note}>{c.detail}</Text></View></View>)}
        <Text style={st.note}>Checks cover the listed traditional placement rules. An architect must review the full design before construction.</Text></View>
      <View style={st.card}><SectionTitle icon="checkmark-done-outline" title="What the check includes" />{['Each room’s zone is worked out from its actual coordinates in the 3 × 3 compass grid of the buildable area, on every floor, and is recalculated when the plot, facing or rooms change.', 'North-east pooja, south-east kitchen, south-west main bedroom, bathrooms, stairs, the open centre, and where the entry door actually sits on the road side.', 'Concept entrance placement, bathroom/stair zones and an open central zone where supported.', 'Exact entrance padas, cooking and bed directions, water tanks, septic tank, site slope, structural design and municipal rules require professional review.'].map(line => <View key={line} style={{ flexDirection: 'row', gap: 10 }}><Ionicons name="ellipse" size={6} color={colors.green} style={{ marginTop: 7 }} /><Text style={[st.note, { flex: 1, fontSize: 13 }]}>{line}</Text></View>)}</View>
      <View style={st.infoBox}><Ionicons name="information-circle-outline" size={18} color={colors.muted} /><Text style={[st.note, { flex: 1 }]}>Vastu is a traditional design preference. These selected rules are not a government approval or a promise of health, wealth or other outcomes.</Text></View>
      <Pressable accessibilityRole="button" onPress={() => onEdit(input)} style={st.outline}><Ionicons name="create-outline" size={18} color={colors.ink} /><Text style={st.outlineText}>Adjust plot & rooms</Text></Pressable>
    </>}

    {tab === 3 && <>
      <View style={st.card}><SectionTitle icon="document-text-outline" title="Project overview" />
        <Text style={st.sub}>{`A ${input.bedrooms}-bedroom concept per floor${input.city ? ' in ' + input.city : ''}, on a ${input.width} × ${input.depth} ft ${input.facing.toLowerCase()}-facing plot. ${input.levels} level${input.levels > 1 ? 's' : ''} with ${input.bathrooms} bathroom${input.bathrooms > 1 ? 's' : ''} per floor${input.pooja ? ' and a pooja space beside the kitchen' : ''}.`}</Text>
        {([['Plot area', `${(Math.round(plan.plotArea * 10) / 10).toLocaleString('en-IN')} sq ft / ${sqftToSqyd(plan.plotArea).toFixed(1)} sq yd / ${sqftToSqm(plan.plotArea).toFixed(1)} sq m`], ['Buildable area (after setbacks)', `${Math.round(plan.build.w * 10) / 10} × ${Math.round(plan.build.h * 10) / 10} ft = ${Math.round(plan.footprint)} sq ft`], ...plan.floors.map(f => [`${f.label} floor area`, `${Math.round(f.area.gross)} sq ft (${Math.round(f.area.usable)} rooms + ${Math.round(f.area.circulation)} circulation + ${Math.round(f.area.walls)} walls)`] as [string, string]), ['Gross built-up', `${Math.round(plan.grossBuiltUp)} sq ft`], ['Open plot area', `${Math.round(plan.openArea)} sq ft`], ['Setbacks (F / R / L / R)', `${Math.round(input.front * 10) / 10} / ${Math.round(input.rear * 10) / 10} / ${Math.round(input.left * 10) / 10} / ${Math.round(input.right * 10) / 10} ft`], ['Facing', input.facing], ['Vastu checks', allPass ? 'Selected rules passed' : `${failed} failed · ${warned} to review`], ['Construction rate', `${inr(input.rate)} / sq ft`], ['Build budget', inr(est.subtotal)], ['Land', inr(est.land)], ['All-in estimate', inr(est.total)]] as [string, string][]).map(([l, v], k) => <View key={l} style={[st.rowBetween, { paddingVertical: 8 }, k > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}><Text style={st.sub}>{l}</Text><Text style={[st.label, { textAlign: 'right', flexShrink: 1 }]}>{v}</Text></View>)}</View>
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="checkbox-outline" title="Before you build" /><View style={st.pill}><Text style={st.pillText}>{(input.checklist || []).filter(k => CHECKLIST.some(c => c.key === k)).length} / {CHECKLIST.length}</Text></View></View>
        {CHECKLIST.map(c => { const on = (input.checklist || []).includes(c.key); return <Pressable key={c.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleStep(c.key)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 6 }}><Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.green : colors.muted} /><View style={{ flex: 1 }}><Text style={[st.label, on && { textDecorationLine: 'line-through', color: colors.muted }]}>{c.label}</Text><Text style={st.note}>{c.hint}</Text></View></Pressable>; })}
        <Text style={st.note}>Press “Save project” to keep your progress on this device.</Text></View>
      <View style={st.infoBox}><Ionicons name="information-circle-outline" size={18} color={colors.muted} /><Text style={[st.note, { flex: 1 }]}>Gross concept dimensions include wall and circulation allowances. Final usable room sizes, structure, services, ventilation and local permission must be resolved in working drawings.</Text></View>
    </>}

    {!!message && <Text style={st.ok}>{message}</Text>}
    <View style={{ height: 96 }} />
  </Screen>
    <View style={st.dock}>
      <Pressable accessibilityRole="button" accessibilityLabel="Share summary" onPress={share} style={[st.outline, { flex: 0, paddingHorizontal: 18 }]}><Ionicons name="share-outline" size={20} color={colors.ink} /></Pressable>
      <Pressable accessibilityRole="button" onPress={save} style={[st.primary, { flex: 1, marginTop: 0 }]}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color="#fff" /><Text style={st.primaryText}>{saved ? 'Update project' : 'Save project'}</Text></Pressable>
    </View>
  </View>;
}

const st = themed(() => StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800', color: colors.ink }, h2: { fontSize: 17, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 13, color: colors.muted, lineHeight: 19 }, note: { fontSize: 12, color: colors.muted, lineHeight: 17 }, label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  card: { backgroundColor: colors.surface, borderRadius: 24, padding: 18, gap: 14, borderWidth: 1, borderColor: 'rgba(237,227,241,0.8)', boxShadow: '0 12px 32px rgba(101,52,220,0.10)' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.ink }, price: { fontSize: 18, fontWeight: '800', color: colors.green },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 14, backgroundColor: colors.green, backgroundImage: gradients.primary },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  outline: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  outlineText: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  smallBtn: { minHeight: 38, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }, smallBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 }, iconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }, stepItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }, stepLabel: { fontSize: 13, color: colors.muted },
  inputBox: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  inputBox2: { minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.ink, fontSize: 15 },
  placeField: { minHeight: 38, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.ink, fontSize: 14 }, // same size as the Dropdown field beside it
  input: { flex: 1, color: colors.ink, fontSize: 15, minWidth: 0 }, suffix: { color: colors.muted, fontSize: 12 },
  areaBox: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: colors.soft }, areaMain: { fontSize: 17, fontWeight: '800', color: colors.ink },
  seg: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 2 }, segOn: { borderColor: colors.green, backgroundColor: colors.soft }, segText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  stepBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }, stepValue: { fontSize: 16, fontWeight: '700', color: colors.ink, minWidth: 16, textAlign: 'center' },
  switch: { width: 46, height: 26, borderRadius: 13, backgroundColor: colors.line, padding: 3, justifyContent: 'center' }, knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  pill: { flexShrink: 0, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, backgroundColor: colors.soft }, pillText: { fontSize: 11, fontWeight: '700', color: colors.green },
  infoBox: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.soft, alignItems: 'flex-start' },
  warn: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.dangerSoft, alignItems: 'center' },
  dark: { flexDirection: 'row', alignItems: 'center', padding: 20, borderRadius: 26, backgroundColor: colors.green, backgroundImage: gradients.primary, gap: 12 },
  darkLabel: { color: '#fff', opacity: 0.85, fontSize: 11, fontWeight: '700', letterSpacing: 1 }, darkValue: { color: '#fff', fontSize: 26, fontWeight: '800' }, darkNote: { color: '#fff', opacity: 0.9, fontSize: 12 },
  emiBox: { borderRadius: 16, padding: 14, gap: 3, backgroundColor: colors.green, backgroundImage: gradients.primary },
  tabs: { flexDirection: 'row', padding: 5, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 8px 24px rgba(101,52,220,0.08)' }, tab: { flex: 1, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 16 }, tabOn: { backgroundColor: colors.green, backgroundImage: gradients.primary }, tabText: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
  stat: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, gap: 2 }, statValue: { fontSize: 16, fontWeight: '800', color: colors.ink },
  space: { width: '48%', padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, gap: 2 },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.soft }, divider: { height: 1, backgroundColor: colors.line }, stageNo: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  hero: { padding: 22, borderRadius: 28, gap: 12, overflow: 'hidden', backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 16px 36px rgba(101,52,220,0.32)' },
  orbA: { position: 'absolute', right: -40, top: -50, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.14)' },
  orbB: { position: 'absolute', right: 40, bottom: -70, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.09)' },
  heroBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.2)' }, heroBadgeText: { color: '#fff', fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: '#fff', fontSize: 25, fontWeight: '800', lineHeight: 31 }, heroSub: { color: '#fff', opacity: 0.92, fontSize: 13.5, lineHeight: 20 },
  glass: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' }, glassText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  heroBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 16, backgroundColor: '#fff', marginTop: 4 }, heroBtnText: { color: colors.green, fontWeight: '800', fontSize: 15 },
  chip: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  progressRow: { flexDirection: 'row', gap: 8 }, progress: { height: 6, borderRadius: 3, backgroundColor: colors.line },
  facing: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, facingOn: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderColor: colors.green }, facingText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  dock: { flexDirection: 'row', gap: 12, paddingLeft: 16, paddingRight: 88, paddingTop: 12, paddingBottom: 14, backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: colors.line, boxShadow: '0 -10px 30px rgba(101,52,220,0.10)' },
  error: { color: colors.danger, fontWeight: '700', fontSize: 13 }, ok: { color: colors.emerald, fontWeight: '700', fontSize: 13 },
}));
