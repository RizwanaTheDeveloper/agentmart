import { t } from '../../i18n';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Screen } from '../../components';
import { useResponsive } from '../../responsive';
import { useBuyer, useBuyerAuth } from '../../state';
import { askFirst } from '../../dialogs';
import { ApiError } from '../../api';
import { deleteCloudPlan, listCloudPlans, openCloudPlan, saveCloudPlan, type CloudPlan } from '../../planner/cloud';
import { colors, gradients, themed } from '../../theme';
import { isDarkTheme } from '../../palette';
import FloorPlan, { MiniPlan } from '../../planner/FloorPlan';
import { BuildingIcon, CuteHouse, MarginSketch, PlotSizeArt, PlotSketch, StyleArt } from '../../planner/HomeArt';
import { Donut, ScoreRing } from '../../planner/Charts';
import { ARCH_STYLES, BUILDING_TYPES, CHECKLIST, ROOM_CATALOG, STYLE_ORDER, TYPE_ORDER, buildPlan, buildableRect, emi, isProgram, layoutOptions, materials, newSpace, normalizeInput, planVariants, plotAreaOf, plotLabel, plotOutline, plotSizeOf, withPlotSize, withTypeSize, CORNER_WORDS, PLOT_SIZES, PRESETS, presetInput, recommendedPlot, type PlotSize, type PresetKey, programArea, programOf, suggestedRate, timeline, defaultInput, dim, estimate, fromFeet, inr, lakh, sqftOf, sqftToSqm, sqftToSqyd, summaryText, toFeet, validate, type ArchStyle, type BuildingType, type Facing, type Plan, type PlanInput, type PlotCorner, type PlotShape, type Quality, type Space } from '../../planner/engine';
import SolverLayout from '../../SolverLayout';
import { deleteProject, loadProjects, markPlanDeleted, saveProject, type Project } from '../../planner/storage';
import { planToDoc } from '../../planner/convert';
import { solvedPlan } from '../../planner/solver/plan';
import { floorAreas, type PlanDoc } from '../../planner/model';
import PlanEditor, { confirmDiscard } from '../../planner/studio/PlanEditor';
import DesignCard, { type CardInfo } from '../../planner/studio/DesignCard';
import { PROMO, shareDesign } from '../../planner/share';
import type { BuyerListing } from '../../data/listings';

// Soft pastel colours that cycle across tiles and icon chips: [background, border / icon].
const pastel = (k: number) => (isDarkTheme()
  ? [['#3A2C5C', '#C3AEFF'], ['#4A2443', '#F3A3E1'], ['#21354D', '#9CC8F7'], ['#1D3B30', '#86DDB5'], ['#45301E', '#F4B77E']]
  : [['#F3EDFF', '#6534DC'], ['#FDEEF7', '#C02B9E'], ['#EAF3FE', '#2F7BD6'], ['#E9F8F1', '#1E9467'], ['#FFF3E6', '#D2731E']])[((k % 5) + 5) % 5];
const tile = (k: number) => { const [bg, ink] = pastel(k); return { backgroundColor: bg, borderColor: ink + '26' }; };
// Each section title gets its own chip colour, picked from its words, so it stays the same everywhere.
const hueOf = (text: string) => [...text].reduce((n, c) => n + c.charCodeAt(0), 0);

// doc: the design changed in the 2D editor, carried through plot edits so it is not lost.
// A wizard opened to edit a project keeps the project (back) to return to. A project's key stays the same while it is open, so
// saving it for the first time (which gives it an id) does not reset the screen; dirty: changed in the wizard, not yet saved.
type ProjectView_ = { name: 'project'; key: string; input: PlanInput; id?: string; tab: number; doc?: PlanDoc; dirty?: boolean };
type View_ = { name: 'home' } | { name: 'wizard'; step: number; input: PlanInput; id?: string; back?: ProjectView_; doc?: PlanDoc } | ProjectView_;
let opened = 0;
const projectKey = () => `project-${++opened}`;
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
  // Plans kept in the buyer's iSmart account, listed when signed in, so a plan made on another device can be opened here.
  const auth = useBuyerAuth(), signedIn = auth.signedIn, getToken = useRef(auth.getToken), [cloud, setCloud] = useState<CloudPlan[]>([]), [cloudNote, setCloudNote] = useState('');
  useEffect(() => { getToken.current = auth.getToken; });
  const refreshCloud = useCallback(() => { if (signedIn) void getToken.current().then(listCloudPlans).then(setCloud, () => setCloud([])); }, [signedIn]);
  useFocusEffect(refreshCloud);
  const openCloud = async (planId: string) => {
    setCloudNote('Opening…');
    try {
      const p = await openCloudPlan(await getToken.current(), planId), mine = projects.find(x => x.id === planId);
      // This device has an older copy: keep it as a separate project, in case it holds changes that never reached the account.
      if (mine) await saveProject({ ...mine.input, name: `${mine.input.name} (this device)`.slice(0, 60) }, undefined, mine.doc ?? null);
      await saveProject(p.input, p.id, p.doc ?? null, p.cloudVersion); refresh(); setCloudNote(''); setView({ name: 'project', key: projectKey(), input: p.input, id: p.id, tab: 0, doc: p.doc }); }
    catch (e) { setCloudNote(e instanceof Error ? e.message : 'Could not open the plan.'); }
  };
  // Removes the account copy. It is noted first, so if this fails the plan still does not come back, and the account copy goes the next time the plans are read.
  const removeCloud = async (planId: string) => {
    await markPlanDeleted(planId, true); setCloud(list => list.filter(c => c.id !== planId)); setCloudNote('');
    if (signedIn) { try { await deleteCloudPlan(await getToken.current(), planId); } catch { /* tried again by listCloudPlans */ } refreshCloud(); }
  };
  const removeProject = async (p: Project) => {
    const inAccount = !!p.cloudVersion || cloud.some(c => c.id === p.id);
    await deleteProject(p.id); refresh();
    if (inAccount) await removeCloud(p.id);
  };
  // Editing goes back to the same project: Back leaves it as it was, "Update plan" shows it with the new plot and rooms.
  if (view.name === 'wizard') return <Wizard key={view.back?.key || 'new'} editing={!!view.back} initial={view.input} step={view.step} onBack={() => setView(view.back ?? { name: 'home' })}
    onCreate={input => setView(view.back ? { ...view.back, input, doc: view.doc, tab: 0, dirty: true } : { name: 'project', key: projectKey(), input, id: view.id, tab: 0, doc: view.doc })} />;
  if (view.name === 'project') return <ProjectView key={view.key} input={view.input} doc={view.doc} id={view.id} dirty={!!view.dirty} tab={view.tab} onTab={tab => setView({ ...view, tab })}
    onEdit={(current, doc, tab, unsaved) => setView({ name: 'wizard', step: 0, input: current, id: view.id, doc, back: { ...view, key: projectKey(), input: current, doc, tab, dirty: unsaved } })}
    onBack={() => { refresh(); setView({ name: 'home' }); }} onSaved={(id, doc, input) => { setView({ ...view, id, doc, input, dirty: false }); refresh(); }} />;
  return <Home projects={projects} onNew={input => setView({ name: 'wizard', step: 0, input: input || defaultInput() })} onOpen={p => setView({ name: 'project', key: projectKey(), input: p.input, id: p.id, tab: 0, doc: p.doc })} cloud={signedIn ? cloud.filter(c => !projects.some(p => p.id === c.id && (p.cloudVersion || 0) >= c.version)) : null} cloudNote={cloudNote} onOpenCloud={openCloud} onDeleteCloud={c => void removeCloud(c.id)} onDelete={removeProject} onDuplicate={async p => { try { await saveProject({ ...p.input, name: `${p.input.name} (copy)` }, undefined, p.doc); setCloudNote(''); } catch (e) { setCloudNote((e as Error).message); } refresh(); }} />;
}

function Home({ projects, cloud, cloudNote, onNew, onOpen, onOpenCloud, onDeleteCloud, onDelete, onDuplicate }: { projects: Project[]; cloud: CloudPlan[] | null; cloudNote: string; onNew: (input?: PlanInput) => void; onOpen: (p: Project) => void; onOpenCloud: (id: string) => void; onDeleteCloud: (plan: CloudPlan) => void; onDelete: (p: Project) => void; onDuplicate: (p: Project) => void }) {
  const { listings } = useBuyer();
  const plots = useMemo(() => listings.filter(p => p.type === 'Plot' && p.purpose === 'Sale').slice(0, 6), [listings]);
  const { width } = useResponsive(), planCell = { width: width >= 1000 ? '25%' : width >= 600 ? '33.33%' : '50%' } as const, plotCell = { width: width >= 900 ? '50%' : '100%' } as const;
  return <Screen>
    <View style={st.hero}>
      <View style={st.orbA} /><View style={st.orbB} />
      <Ionicons name="sparkles" size={14} color="rgba(255,255,255,0.8)" style={{ position: 'absolute', right: 132, top: 24 }} />
      <View style={st.heroArt}><CuteHouse ink="#FF9F5A" floors={2} width={126} /></View>
      <View style={st.heroBadge}><Ionicons name="sparkles" size={13} color="#fff" /><Text style={st.heroBadgeText}>NEW · HOME PLANNER</Text></View>
      <Text accessibilityRole="header" style={[st.heroTitle, { paddingRight: 100 }]}>Design your dream home before you build it</Text>
      <Text style={st.heroSub}>A compass-aligned layout, Vastu review and a clear budget for any plot, in a minute.</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{[['compass-outline', 'Vastu aware'], ['grid-outline', 'Floor plan'], ['wallet-outline', 'Cost estimate']].map(([icon, label]) => <View key={label} style={st.glassTile}><View style={st.glassIcon}><Ionicons name={icon as 'compass-outline'} size={18} color="#fff" /></View><Text numberOfLines={2} style={[st.glassText, { textAlign: 'center' }]}>{label}</Text></View>)}</View>
      <Pressable accessibilityRole="button" onPress={() => onNew()} style={st.heroBtn}><Text style={st.heroBtnText}>Start a new project</Text><Ionicons name="arrow-forward" size={18} color="#6534DC" /></Pressable>
    </View>
    {plots.length > 0 && <View style={{ gap: 10 }}>
      <SectionTitle icon="map-outline" title="Plan on a listed plot" />
      <View style={st.cells}>{plots.map((p, k) => { const f = plotFrom(p), [bg, ink] = pastel(k); return <View key={p.id} style={[st.cell, plotCell]}><View style={[st.card, st.plotCard]}>
        <View style={[st.cardRow, { alignItems: 'center' }]}>
          <View style={[st.plotArt, { backgroundColor: bg }]}><PlotSketch width={f.width!} depth={f.depth!} facing={f.facing!} ink={ink} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 7 }}>
            <View style={{ gap: 2 }}><Text numberOfLines={2} style={st.cardTitle}>{p.title}</Text><Text numberOfLines={1} style={st.sub}>{p.locality ? p.locality + ', ' : ''}{p.city}</Text></View>
            <Text style={st.price}>{lakh(p.price)}</Text>
            <View style={st.chipRow}><InfoChip icon="resize-outline" text={`${f.width} × ${f.depth} ft (est.)`} k={0} /><InfoChip icon="compass-outline" text={f.facing || ''} k={3} /></View>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => onNew({ ...defaultInput(), ...f, plotId: p.id } as PlanInput)} style={({ pressed }) => [st.smallBtn, st.plotBtn, pressed && { opacity: 0.85 }]}><Ionicons name="sparkles" size={15} color="#fff" /><Text style={st.smallBtnText}>Plan on this plot</Text></Pressable>
      </View></View>; })}</View>
    </View>}
    <View style={{ gap: 10 }}>
      <SectionTitle icon="bookmark-outline" title="Saved projects" count={projects.length} />
      {projects.length === 0 ? <View style={st.emptyPlans}><CuteHouse ink={pastel(0)[1]} width={112} /><Text style={[st.sub, { textAlign: 'center', maxWidth: 270 }]}>No saved projects yet. Create a concept and press “Save project”.</Text></View>
        : <View style={st.cells}>{projects.map((p, k) => <View key={p.id} style={[st.cell, planCell]}>
          <PlanTile name={p.input.name} k={k} floors={p.input.levels} synced={!!p.cloudVersion} onOpen={() => onOpen(p)} onDuplicate={() => onDuplicate(p)}
            onDelete={() => askFirst(t('Delete project?'), p.cloudVersion ? `${p.input.name}\n${t('It is also removed from your iSmart account.')}` : p.input.name, t('Delete'), () => onDelete(p))}>
            <View style={st.chipRow}><InfoChip icon="resize-outline" text={plotLabel(p.input)} k={0} />{!!p.input.city && <InfoChip icon="location-outline" text={p.input.city} k={2} />}</View>
          </PlanTile>
        </View>)}</View>}
      {cloud === null ? <Text style={st.note}>Sign in to keep your plans in your iSmart account and open them on any device.</Text>
        : cloud.length > 0 && <View style={{ gap: 10 }}>
          <SectionTitle icon="cloud-outline" title="In your iSmart account" sub="Saved or changed on another device" count={cloud.length} />
          <View style={st.cells}>{cloud.map((c, k) => <View key={c.id} style={[st.cell, planCell]}>
            <PlanTile name={c.name} k={k + 1} onOpen={() => onOpenCloud(c.id)} onDelete={() => askFirst(t('Delete project?'), `${c.name}\n${t('It is also removed from your iSmart account.')}`, t('Delete'), () => onDeleteCloud(c))}>
              <Text numberOfLines={1} style={st.note}>Saved {new Date(c.updatedAt).toLocaleDateString('en-IN')}</Text>
            </PlanTile>
          </View>)}</View>
        </View>}
      {!!cloudNote && <Text style={st.note}>{cloudNote}</Text>}
    </View>
  </Screen>;
}

// A saved plan on the first page: a little house in the tile's own colour, its name and facts, then Open and Delete.
function PlanTile({ name, k, floors, synced, children, onOpen, onDuplicate, onDelete }: { name: string; k: number; floors?: number; synced?: boolean; children: React.ReactNode; onOpen: () => void; onDuplicate?: () => void; onDelete: () => void }) {
  const [bg, ink] = pastel(k);
  return <View style={st.planTile}>
    <Pressable accessible={false} onPress={onOpen} style={({ pressed }) => [{ flexGrow: 1 }, pressed && { opacity: 0.85 }]}>
      <View style={[st.planArt, { backgroundColor: bg }]}><CuteHouse ink={ink} floors={floors} width={112} /></View>
      <View style={st.planText}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text numberOfLines={1} style={[st.planName, { flexShrink: 1 }]}>{name}</Text>{synced && <Ionicons name="cloud-done-outline" size={15} color={colors.emerald} accessibilityLabel={t('Also in your account')} />}</View>{children}</View>
    </Pressable>
    {onDuplicate && <Pressable accessibilityRole="button" accessibilityLabel={t('Duplicate {v0}', { v0: name })} hitSlop={6} onPress={onDuplicate} style={({ pressed }) => [st.roundAction, st.planCopy, pressed && { opacity: 0.7 }]}><Ionicons name="copy-outline" size={16} color={ink} /></Pressable>}
    <View style={st.planActions}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Open {v0}', { v0: name })} onPress={onOpen} style={({ pressed }) => [st.smallBtn, { flex: 1, paddingHorizontal: 8 }, pressed && { opacity: 0.85 }]}><Text numberOfLines={1} style={st.smallBtnText}>Open</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Delete {v0}', { v0: name })} hitSlop={6} onPress={onDelete} style={({ pressed }) => [st.roundAction, { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.dangerSoft }, pressed && { opacity: 0.7 }]}><Ionicons name="trash-outline" size={17} color={colors.danger} /></Pressable>
    </View>
  </View>;
}

// Other arrangements of the same rooms that fit, best first; the person picks one. The first is the planner's own choice.
function VariantPicker({ input, solved, onPick }: { input: PlanInput; solved: boolean; onPick: (variant: number) => void }) {
  const variants = useMemo(() => planVariants(input), [input]);
  if (variants.length < 2) return null;
  const current = solved ? undefined : input.variant ?? variants[0].variant; // a solver layout is none of these
  return <View style={st.card}>
    <SectionTitle icon="git-compare-outline" title="Other arrangements" sub={`${variants.length} layouts of the same rooms that fit your plot. The first is the planner's pick.`} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4 }}>
      {variants.map(v => { const on = v.variant === current; return <Pressable key={v.variant} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t(v.title)}: ${t(v.detail)}`} onPress={() => onPick(v.variant)} style={[st.optionCard, on && { borderColor: colors.green, borderWidth: 2 }]}>
        <View style={st.rowBetween}><View style={st.pill}><Text style={st.pillText}>{v.title}</Text></View>{on && <Ionicons name="checkmark-circle" size={18} color={colors.green} />}</View>
        <View style={st.optionPreview}><MiniPlan plan={v.plan} input={v.input} width={170} /></View>
        <Text style={st.note} numberOfLines={4}>{v.detail}</Text>
      </Pressable>; })}
    </ScrollView>
  </View>;
}

function FitNotice({ plan, input, onApply, onUse }: { plan: Plan; input: PlanInput; onApply?: (alt: NonNullable<Plan['alternative']>) => void; onUse?: (next: PlanInput) => void }) {
  const errors = plan.issues.filter(x => x.level === 'error'), warns = plan.issues.filter(x => x.level === 'warn' && x.id !== 'alt'), note = plan.issues.find(x => x.id === 'alt');
  const tight = plan.program && plan.issues.some(x => x.level === 'error' || x.id.startsWith('scale'));
  // Layouts that fit, worked out from the person's own rooms: smaller rooms, fewer rooms, another floor, open plan, no car porch.
  const options = useMemo(() => tight && onUse ? layoutOptions(input) : [], [tight, input, onUse]);
  if (!errors.length && !warns.length) return null;
  return <View style={{ gap: 10 }}><View style={st.warn}><Ionicons name="alert-circle-outline" size={18} color={colors.danger} /><View style={{ flex: 1, gap: 6 }}>
    {errors.length > 0 && <Text style={[st.label, { color: colors.danger }]}>{errors.length === 1 ? 'One room does not fit' : `${errors.length} rooms or openings do not fit`}</Text>}
    {[...errors.slice(0, 3), ...warns].map(x => <Text key={x.id} style={[st.note, { color: colors.danger }]}>{x.message}</Text>)}
    {errors.length > 3 && <Text style={[st.note, { color: colors.danger }]}>…and {errors.length - 3} more. Your rooms are all kept in the drawing so you can see what is tight.</Text>}
    {note && <Text style={[st.note, { color: colors.ink, fontWeight: '700' }]}>{note.message}</Text>}
    {plan.alternative && onApply && <Pressable accessibilityRole="button" onPress={() => onApply(plan.alternative!)} style={st.smallBtn}><Text style={st.smallBtnText}>Use this alternative</Text></Pressable>}
  </View></View>
    {options.length > 0 && onUse && <View style={st.card}>
      <SectionTitle icon="sparkles-outline" title="Layouts that fit your plot" sub={`${options.length} option${options.length > 1 ? 's' : ''} where every room keeps a usable size. Pick one, then fine-tune the sizes.`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4 }}>
        {options.map((o, k) => <View key={o.key} style={st.optionCard}>
          <View style={st.rowBetween}><View style={st.pill}><Text style={st.pillText}>Option {k + 1}</Text></View>{k === 0 && <Text style={[st.note, { color: colors.emerald, fontWeight: '700' }]}>Closest to yours</Text>}</View>
          <View style={st.optionPreview}><MiniPlan plan={o.plan} input={o.input} width={170} /></View>
          <Text style={st.label}>{o.title}</Text>
          <Text style={st.note} numberOfLines={3}>{o.detail}</Text>
          <Text style={st.note}>{o.input.levels === 1 ? 'Ground floor' : `G + ${o.input.levels - 1}`} · {Math.round(o.plan.grossBuiltUp).toLocaleString('en-IN')} sq ft built</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Use option {v0}: {v1}', { v0: k + 1, v1: o.title })} onPress={() => onUse(o.input)} style={[st.smallBtn, { marginTop: 'auto' }]}><Text style={st.smallBtnText}>Use this layout</Text></Pressable>
        </View>)}
      </ScrollView>
    </View>}
  </View>;
}
function SectionTitle({ icon, title, sub, count }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub?: string; count?: number }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 0 }}><View style={[st.chip, { backgroundColor: pastel(hueOf(title))[0], backgroundImage: 'none' }]}><Ionicons name={icon} size={18} color={pastel(hueOf(title))[1]} /></View><View style={{ flex: 1, minWidth: 0 }}><Text style={st.h2}>{title}</Text>{sub ? <Text style={st.note}>{sub}</Text> : null}</View>{!!count && <View style={[st.pill, { backgroundColor: pastel(hueOf(title))[0], backgroundImage: 'none' }]}><Text style={[st.pillText, { fontSize: 13, color: pastel(hueOf(title))[1] }]}>{count}</Text></View>}</View>;
}
// A small pastel chip with an icon, for facts such as plot size, facing and floors.
function InfoChip({ icon, text, k }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string; k: number }) {
  const [bg, ink] = pastel(k);
  return <View style={[st.infoChip, { backgroundColor: bg }]}><Ionicons name={icon} size={12} color={ink} /><Text numberOfLines={1} style={[st.infoChipText, { color: ink }]}>{text}</Text></View>;
}
function Num({ label, value, onChange, suffix, flex = 1 }: { label: string; value: number; onChange: (n: number) => void; suffix?: string; flex?: number }) {
  const [text, setText] = useState(String(value));
  return <View style={{ flex, gap: 6 }}><Text style={st.label}>{label}</Text><View style={st.inputBox}><TextInput accessibilityLabel={t(label)} keyboardType="decimal-pad" value={text} onChangeText={v => { const clean = v.replace(/[^\d.]/g, ''); setText(clean); onChange(Number(clean) || 0); }} style={st.input} placeholderTextColor={colors.muted} />{suffix ? <Text style={st.suffix}>{suffix}</Text> : null}</View></View>;
}
type RoomIcon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
function RowIcon({ icon, k }: { icon: RoomIcon; k: number }) {
  const [bg, ink] = pastel(k);
  return <View style={[st.typeIcon, { backgroundColor: bg }]}><MaterialCommunityIcons name={icon} size={21} color={ink} /></View>;
}
function Stepper({ icon, k, label, hint, value, min, max, onChange }: { icon: RoomIcon; k: number; label: string; hint: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return <View style={st.choiceRow}><RowIcon icon={icon} k={k} /><View style={{ flex: 1, minWidth: 0 }}><Text style={st.label}>{label}</Text><Text style={st.note}>{hint}</Text></View><View style={st.countBox}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Less {label}', { label })} accessibilityState={{ disabled: value <= min }} hitSlop={4} onPress={() => onChange(Math.max(min, value - 1))} style={({ pressed }) => [st.countBtn, value <= min && { opacity: 0.4 }, pressed && st.pressed]}><Ionicons name="remove" size={18} color={colors.green} /></Pressable><Text style={[st.stepValue, { minWidth: 26, fontSize: 17, fontWeight: '800' }]}>{value}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={t('More {label}', { label })} accessibilityState={{ disabled: value >= max }} hitSlop={4} onPress={() => onChange(Math.min(max, value + 1))} style={({ pressed }) => [st.countBtn, st.countMore, value >= max && { opacity: 0.4 }, pressed && st.pressed]}><Ionicons name="add" size={18} color="#fff" /></Pressable></View></View>;
}
function Toggle({ icon, k, label, hint, value, onChange }: { icon: RoomIcon; k: number; label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={({ pressed }) => [st.choiceRow, value && st.choiceOn, pressed && { opacity: 0.9 }]}><RowIcon icon={icon} k={k} /><View style={{ flex: 1, minWidth: 0 }}><Text style={st.label}>{label}</Text><Text style={st.note}>{hint}</Text></View><View style={[st.switch, value && { backgroundColor: colors.fill, backgroundImage: gradients.primary }]}><View style={[st.knob, value && { alignSelf: 'flex-end' }]} /></View></Pressable>;
}
// One line of the budget: what it is for on the left, the amount on the right, and a large amount again in lakh or crore.
function MoneyRow({ icon, k, label, value, suffix, onChange, strong }: { icon: RoomIcon; k: number; label: string; value: number; suffix: string; onChange: (n: number) => void; strong?: boolean }) {
  const [text, setText] = useState(String(value)), narrow = useResponsive().width < 390;
  return <View style={[st.choiceRow, narrow && { gap: 8 }, strong && st.choiceOn]}><RowIcon icon={icon} k={k} /><View style={{ flex: 1, minWidth: 0 }}><Text style={st.label}>{label}</Text>{suffix === '₹' && value >= 100000 && <Text style={[st.note, { color: colors.green, fontWeight: '700' }]}>{lakh(value)}</Text>}</View>
    <View style={[st.moneyBox, narrow && { width: 112, paddingHorizontal: 9 }]}><TextInput accessibilityLabel={t(label)} keyboardType="decimal-pad" value={text} onChangeText={v => { const clean = v.replace(/[^\d.]/g, ''); setText(clean); onChange(Number(clean) || 0); }} style={[st.moneyInput, narrow && { fontSize: 14 }]} /><Text style={st.suffix}>{suffix}</Text></View></View>;
}
// The parts of the estimate in the colours of its bar, which sit on the purple card in both themes.
const costParts = (e: ReturnType<typeof estimate>): [string, number, string][] => ([['Construction', e.construction, '#FFFFFF'], ['External works', e.external, '#FFC95C'], ['Interiors allowance', e.interiors, '#8FE8C8'], ['Contingency', e.contingency, '#FFA8D8'], ['Land cost', e.land, '#9FD0FF']] as [string, number, string][]).filter(x => x[1] > 0);
const QUALITY_LOOK: Record<Quality, [RoomIcon, number]> = { economy: ['piggy-bank-outline', 3], standard: ['home-heart', 0], premium: ['crown-outline', 4] };
type ShapeKind = 'rect' | 'four' | 'cut' | 'notch';
// The plan for these inputs, worked out just after the screen has updated (laying out a house can take a moment on a phone)
// and only while a step shows it. Quick changes, such as typing a size, wait for a short pause. Until the new plan is ready
// the last one stays, with busy set.
function useLatePlan(i: PlanInput, on: boolean): { plan: Plan | null; busy: boolean } {
  const [done, setDone] = useState<{ input: PlanInput; plan: Plan | null } | null>(null);
  useEffect(() => {
    if (!on || done?.input === i) return;
    const timer = setTimeout(() => setDone({ input: i, plan: validate(i) ? null : buildPlan(i) }), 150);
    return () => clearTimeout(timer);
  }, [i, on, done]);
  return { plan: done?.plan ?? null, busy: on && done?.input !== i };
}
function Segments<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  return <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{options.map(o => <Pressable key={String(o.value)} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} onPress={() => onChange(o.value)} style={[st.seg, o.value === value && st.segOn]}><Text style={[st.segText, o.value === value && { color: colors.green }]}>{o.label}</Text>{o.sub ? <Text style={st.note}>{o.sub}</Text> : null}</Pressable>)}</View>;
}

// A number box that follows its value when it changes from outside (a new suggestion), but keeps what the person is typing.
function SizeInput({ label, value, onChange, suffix }: { label: string; value: number; onChange: (n: number) => void; suffix: string }) {
  const [text, setText] = useState(String(value)), [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); if ((Number(text) || 0) !== value) setText(String(value)); }
  return <View style={st.sizeBox}><TextInput accessibilityLabel={t(label)} keyboardType="decimal-pad" value={text} onChangeText={v => { const clean = v.replace(/[^\d.]/g, ''); setText(clean); if (Number(clean) > 0) onChange(Number(clean)); }} style={st.sizeInput} /><Text style={st.suffix}>{suffix}</Text></View>;
}

const LEVEL_TAG: Record<Space['level'], string> = { ground: 'Ground floor', upper: 'Each upper floor', all: 'Every floor', any: 'Any floor' };
const ZONE_TAG: Record<Space['zone'], string> = { front: 'front', side: '', back: 'back', outdoor: 'outdoors' };

// The icon and pastel colour of a room, from its name first and then its kind: [words in the name, icon, colour].
const ROOM_LOOKS: [RegExp, RoomIcon, number][] = [
  [/bed|guest room/i, 'bed-double-outline', 0], [/wardrobe/i, 'hanger', 1], [/toilet/i, 'toilet', 2], [/bath/i, 'shower', 2], [/kitchen/i, 'stove', 4], [/dining|restaurant/i, 'silverware-fork-knife', 4], [/caf|snack/i, 'coffee-outline', 4],
  [/utility|laundry/i, 'washing-machine', 2], [/store|pantry/i, 'package-variant-closed', 4], [/meter|generator/i, 'flash-outline', 4], [/security/i, 'shield-home-outline', 2], [/stairs/i, 'stairs', 0], [/lift/i, 'elevator-passenger-outline', 2],
  [/parking|porch|drop-off/i, 'car-outline', 2], [/pool/i, 'pool', 2], [/garden|courtyard|play/i, 'tree-outline', 3], [/balcony|sit-out/i, 'balcony', 3], [/gym/i, 'dumbbell', 1], [/theatre|screen|stage|auditorium/i, 'theater', 1], [/projection/i, 'projector', 1], [/ticket/i, 'ticket-confirmation-outline', 1],
  [/library|study/i, 'bookshelf', 3], [/office|staff|reception/i, 'briefcase-outline', 0], [/shop/i, 'storefront-outline', 4], [/flat/i, 'home-city-outline', 1], [/spa/i, 'flower-tulip-outline', 1], [/entrance|foyer/i, 'door-open', 3], [/living|lounge|hall/i, 'sofa-outline', 1],
];
const roomLook = (name: string): [RoomIcon, number] => { const look = ROOM_LOOKS.find(([words]) => words.test(name)); return look ? [look[1], look[2]] : ['floor-plan', 0]; };

// Every room with how many and its width × length; the layout is drawn from these sizes. Starts from a suggestion for the plot.
function RoomsEditor({ input, onChange }: { input: PlanInput; onChange: (program: Space[] | undefined) => void }) {
  const list = useMemo(() => programOf(input), [input]), edited = !!input.program?.length;
  const unit = input.unit, suffix = unit === 'ft' ? 'ft' : 'm', shown = (ft: number) => Math.round(fromFeet(ft, unit) * 10) / 10;
  const update = (id: string, patch: Partial<Space>) => onChange(list.map(s => s.id === id ? { ...s, ...patch } : s));
  const remove = (id: string) => onChange(list.filter(s => s.id !== id));
  const add = (c: Omit<Space, 'id' | 'count'>) => { const same = list.find(s => s.name === c.name && s.zone === c.zone && s.level === c.level); onChange(same ? list.map(s => s === same ? { ...s, count: s.count + 1 } : s) : [...list, newSpace(c)]); };
  const b = buildableRect(input), avail = Math.max(0, b.w) * Math.max(0, b.h) * input.levels, need = programArea(list, input.levels), pct = avail ? need / avail : 0;
  const full = pct > 0.92 ? '#C2334D' : pct > 0.8 ? '#B86E00' : '#187D68'; // dark enough for the white figure, in both themes
  const levelsNote = (s: Space) => input.levels > 1 || s.level === 'ground' ? LEVEL_TAG[s.level] : 'Ground floor';
  return <View style={st.card}>
    <View style={st.rowBetween}><SectionTitle icon="resize-outline" title="Rooms and sizes" sub="How many of each room, and its width × length." />{edited && <Pressable accessibilityRole="button" onPress={() => onChange(undefined)} style={st.ghostBtn}><Ionicons name="refresh" size={14} color={colors.green} /><Text style={st.ghostText}>Suggest again</Text></Pressable>}</View>
    {/* How much of the floor space the rooms take. */}
    <View style={st.fillBox}>
      <View style={st.rowBetween}><View style={{ flex: 1, minWidth: 0 }}><Text style={st.areaMain}>{Math.round(need).toLocaleString('en-IN')} sq ft of rooms</Text><Text style={st.note}>{Math.round(avail).toLocaleString('en-IN')} sq ft can be built ({input.levels} floor{input.levels > 1 ? 's' : ''})</Text></View>
        <View style={[st.fillBadge, { backgroundColor: full }]}><Text style={st.fillBadgeText}>{Math.round(pct * 100)}%</Text></View></View>
      <View style={st.fillBar}><View style={{ width: `${Math.min(100, pct * 100)}%`, height: 10, borderRadius: 5, backgroundColor: full }} /></View>
      <Text style={st.note}>{pct > 0.92 ? 'More than the plot can take with corridors and walls: rooms will be drawn smaller. Remove rooms, add a floor or reduce sizes.' : pct < 0.5 ? 'Plenty of space: the rest of the plot becomes lawn and open space.' : 'Fits the plot. Corridors, walls and gardens use the rest.'}{edited ? '' : ' Suggested for your plot — edit anything.'}</Text>
    </View>
    {list.map(s => <View key={s.id} style={st.roomRow}>
      <View style={st.rowBetween}><RowIcon icon={roomLook(s.name)[0]} k={roomLook(s.name)[1]} />
        <View style={{ flex: 1, minWidth: 0 }}><Text style={st.label}>{s.name}</Text><Text style={st.note}>{[levelsNote(s), ZONE_TAG[s.zone]].filter(Boolean).join(' · ')} · {Math.round(s.w * s.l * s.count).toLocaleString('en-IN')} sq ft{s.count > 1 ? ` (${s.count} × ${Math.round(s.w * s.l)})` : ''}</Text></View>
        {!s.entry && <View style={st.countBox}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Fewer {v0}', { v0: s.name })} onPress={() => s.count > 1 ? update(s.id, { count: s.count - 1 }) : remove(s.id)} hitSlop={4} style={({ pressed }) => [st.miniBtn, pressed && st.pressed]}><Ionicons name={s.count > 1 ? 'remove' : 'trash-outline'} size={16} color={s.count > 1 ? colors.green : colors.danger} /></Pressable>
          <Text style={[st.stepValue, { minWidth: 22 }]}>{s.count}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('More {v0}', { v0: s.name })} onPress={() => update(s.id, { count: Math.min(99, s.count + 1) })} hitSlop={4} style={({ pressed }) => [st.miniBtn, st.countMore, pressed && st.pressed]}><Ionicons name="add" size={16} color="#fff" /></Pressable>
        </View>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <SizeInput label={`${s.name} width`} value={shown(s.w)} suffix={suffix} onChange={n => update(s.id, { w: Math.max(3, toFeet(n, unit)) })} />
        <Text style={st.note}>×</Text>
        <SizeInput label={`${s.name} length`} value={shown(s.l)} suffix={suffix} onChange={n => update(s.id, { l: Math.max(3, toFeet(n, unit)) })} />
      </View>
    </View>)}
    <Text style={st.label}>Add a room</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{ROOM_CATALOG.map(c => { const [icon, k] = roomLook(c.name), [bg, ink] = pastel(k); return <Pressable key={c.name} accessibilityRole="button" accessibilityLabel={t('Add {v0}', { v0: c.name })} onPress={() => add(c)} style={({ pressed }) => [st.addChip, { backgroundColor: bg, borderColor: ink + '33' }, pressed && st.pressed]}><MaterialCommunityIcons name={icon} size={17} color={ink} /><Text style={[st.addChipText, { color: colors.ink }]}>{c.name}</Text><Ionicons name="add" size={15} color={ink} /></Pressable>; })}</View>
  </View>;
}

function Wizard({ initial, step: start, editing, onBack, onCreate }: { initial: PlanInput; editing: boolean; step: number; onBack: () => void; onCreate: (input: PlanInput) => void }) {
  const [i, setI] = useState<PlanInput>(initial), [step, setStep] = useState(start), [error, setError] = useState(''), [presetNote, setPresetNote] = useState(''), [preset, setPreset] = useState<PresetKey | null>(null), [plotHint, setPlotHint] = useState<{ width: number; depth: number } | null | 'none'>(null);
  const { compact, width: screenWidth } = useResponsive(), compactTiles = screenWidth < 390; // three tiles across need smaller words there
  const [sized, setSized] = useState(0); // counts the times the app, not the person, set the plot size
  const set = <K extends keyof PlanInput>(key: K, v: PlanInput[K]) => setI(old => ({ ...old, [key]: v }));
  const unitSuffix = i.unit === 'ft' ? 'ft' : 'm', shown = (ft: number) => Math.round(fromFeet(ft, i.unit) * 10) / 10;
  // The boxes keep the text being typed, so they are made anew when the app itself sets the size.
  const dimension = (label: string, key: 'width' | 'depth' | 'front' | 'rear' | 'left' | 'right') => <Num key={`${key}-${i.unit}-${sized}`} label={label} value={shown(i[key])} suffix={unitSuffix} onChange={n => set(key, toFeet(n, i.unit))} />;
  // New plots are rectangles. A project saved earlier with four unequal sides, a cut corner or an L shape keeps its shape, and
  // its own sides can still be edited. The depth follows the plot's (the longer side of a four-sided one), for older readers.
  const irregular = !!i.shape, shapeKind: ShapeKind = i.shape ? i.shape.kind ?? 'four' : 'rect';
  const shapeDepth = (sh: PlotShape) => sh.kind === 'cut' || sh.kind === 'notch' ? sh.depth : Math.max(sh.left, sh.right);
  const setShape = (patch: Record<string, number | string>) => setI(old => {
    if (!old.shape) return old;
    const shape = { ...old.shape, ...patch } as PlotShape;
    return { ...old, shape, depth: shapeDepth(shape), program: undefined };
  });
  const side = (label: string, key: 'rear' | 'left' | 'right' | 'depth' | 'a' | 'b' | 'w' | 'd') => <Num key={`${key}-${i.unit}`} label={label} value={shown(Number((i.shape as Record<string, unknown> | undefined)?.[key]) || 0)} suffix={unitSuffix} onChange={n => setShape({ [key]: toFeet(n, i.unit) })} />;
  const cornerPick = i.shape && (i.shape.kind === 'cut' || i.shape.kind === 'notch') ? <View style={{ gap: 6 }}><Text style={st.label}>{i.shape.kind === 'cut' ? 'Corner cut off' : 'Corner notched out'}</Text><Segments value={i.shape.corner} options={(['front-left', 'front-right', 'rear-left', 'rear-right'] as PlotCorner[]).map(c => ({ value: c, label: CORNER_WORDS[c][0].toUpperCase() + CORNER_WORDS[c].slice(1) }))} onChange={v => setShape({ corner: v })} /></View> : null;
  const outlineProblem = i.shape ? (o => typeof o === 'string' ? o : '')(plotOutline(i.width, i.shape)) : '';
  const plotArea = outlineProblem ? 0 : plotAreaOf(i);
  const next = () => {
    if (step === 0) { const problem = validate(i); if (problem) { setError(problem); return; } }
    setError(''); if (step < 2) setStep(step + 1); else onCreate(i);
  };
  // The plan behind the fit notice (Spaces) and the budget (Budget): not needed on the Plot step, and worked out after the
  // screen has answered the tap, so choosing a quick start or a room count never freezes the screen.
  const { plan, busy } = useLatePlan(i, step >= 1);
  const est = useMemo(() => plan ? estimate(i, plan) : null, [i, plan]);
  const pickQuality = (q: Quality) => setI(old => ({ ...old, quality: q, rate: suggestedRate(old, q) }));
  // A new building type starts from its usual plot size, a fresh room suggestion, a floor count it allows and its own rate.
  const pickType = (type: BuildingType) => { setPreset(null); setPresetNote(''); setPlotHint(null); setSized(n => n + 1); setI(old => {
    const meta = BUILDING_TYPES[type], next = { ...withTypeSize(old, type), program: undefined, levels: Math.min(type === 'house' && !old.customSizes ? 3 : meta.maxLevels, type === 'apartment' && old.type !== 'apartment' ? 4 : old.levels) };
    return { ...next, bedrooms: type === 'mansion' ? Math.max(old.bedrooms, 5) : type === 'apartment' ? Math.min(old.bedrooms, 4) : old.bedrooms, rate: suggestedRate(next, old.quality) };
  }); };
  const pickSize = (size: PlotSize) => { setPreset(null); setPresetNote(''); setPlotHint(null); setSized(n => n + 1); setI(old => withPlotSize(old, size)); };
  const sizes = i.plotId ? undefined : PLOT_SIZES[i.type || 'house'], sizeOn = plotSizeOf(i); // a listed plot keeps its own size
  const pickArch = (arch: ArchStyle) => setI(old => ({ ...old, arch, style: arch === 'modern' ? 'open' : 'balanced', program: old.program, rate: suggestedRate({ ...old, arch }, old.quality) }));
  const useOption = useCallback((next: PlanInput) => setI(next), []);
  // A quick start fills the rooms and the smallest plot that fits them; a plot chosen from a listing keeps its size.
  const applyPreset = (key: PresetKey) => {
    const next = presetInput(key, i), out: PlanInput = i.plotId ? { ...next, width: i.width, depth: i.depth } : { ...next, shape: undefined }; // a quick start sets a rectangular plot
    setI(out); setPlotHint(null); setPreset(key); setSized(n => n + 1);
    setPresetNote(key === 'custom' ? 'Add your own rooms and sizes on the next step.' : i.plotId ? 'Rooms set. The listed plot keeps its size.' : `Plot set to ${out.width} × ${out.depth} ft (frontage × depth), the smallest on which this home fits with the usual margins. Change it if yours differs.`);
  };
  const findPlot = () => setPlotHint(recommendedPlot(i) ?? 'none');
  const homeLike = ['house', 'villa', 'mansion'].includes(i.type || 'house');
  const setOption = (key: 'balcony' | 'utilityRoom' | 'terraceStairs' | 'duplex', v: boolean) => setI(old => ({ ...old, [key]: v, program: undefined, variant: undefined }));
  const program = isProgram(i), meta = BUILDING_TYPES[i.type || 'house'], maxLevels = program ? meta.maxLevels : 3;
  const roomsLabel = i.type === 'apartment' ? 'Bedrooms per flat' : 'Bedrooms', roomsHint = i.type === 'apartment' ? 'BHK of each flat' : program ? 'In the whole building' : 'Per floor';
  const maxBeds = i.type !== 'apartment' && program ? 12 : 4, showBeds = meta.residential, showBaths = meta.residential && i.type !== 'apartment';
  // Each step opens at its top.
  return <Screen key={step}>
    {/* Header: where you are (finished steps show a tick) over a drawing that grows with the floors chosen. */}
    <View style={st.wizHero}><View style={st.orbA} /><View style={st.orbB} />
      <View style={st.wizArt}><CuteHouse ink="#FF9F5A" floors={i.levels} width={compact ? 88 : 108} /></View>
      <View style={[st.header, { paddingRight: compact ? 84 : 104, minHeight: 72 }]}><Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={step === 0 ? onBack : () => setStep(step - 1)} style={({ pressed }) => [st.wizBack, pressed && st.pressed]}><Ionicons name="arrow-back" size={22} color="#fff" /></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" numberOfLines={2} style={st.wizTitle}>{editing ? 'Edit project' : 'New home project'}</Text><Text numberOfLines={2} style={st.wizSub}>A home, thoughtfully planned</Text></View></View>
      <View style={st.stepRow}>{['Plot', 'Spaces', 'Budget'].map((label, k) => { const done = k < step, on = k === step; return <Fragment key={label}>
        {k > 0 && <View style={[st.stepLine, k <= step && st.stepLineOn]} />}
        <View style={st.stepItem2}><View style={[st.stepBubble, (done || on) && st.stepBubbleOn, on && st.stepBubbleNow]}>{done ? <Ionicons name="checkmark" size={17} color="#6534DC" /> : <Text style={[st.stepNum, on && { color: '#6534DC' }]}>{k + 1}</Text>}</View><Text style={[st.stepLabel, (done || on) && { opacity: 1, fontWeight: '800' }]}>{label}</Text></View>
      </Fragment>; })}</View>
    </View>
    {step === 0 && <>
      {!editing && <View style={st.card}>
        <SectionTitle icon="flash-outline" title="Quick start" sub="Pick a common home to fill in the rooms and a plot that fits. Change anything afterwards." />
        <View style={st.typeGrid}>{PRESETS.map((p, k) => { const on = preset === p.key, [bg, ink] = pastel(k), own = p.key === 'custom'; return <Pressable key={p.key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t(p.label)}: ${t(p.sub)}`} onPress={() => applyPreset(p.key)} style={({ pressed }) => [own ? st.presetOwn : st.presetTile, on && st.typeTileOn, pressed && st.pressed]}>
          {own ? <View style={[st.typeIcon, { backgroundColor: on ? 'rgba(255,255,255,0.22)' : bg }]}><Ionicons name="options-outline" size={20} color={on ? '#fff' : ink} /></View>
            : <View style={[st.presetArt, { backgroundColor: on ? 'rgba(255,255,255,0.2)' : bg }]}><CuteHouse ink={on ? '#FF9F5A' : ink} floors={p.input.levels ?? 1} width={76} /></View>}
          <View style={own ? { flex: 1, minWidth: 0 } : st.presetText}><Text numberOfLines={1} style={[st.typeLabel, on && { color: '#fff' }]}>{p.label}</Text><Text style={[st.typeSub, !own && { textAlign: 'center' }, on && { color: '#fff', opacity: 0.92 }]}>{p.sub}</Text></View>
          {own && !on && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}{on && <View style={own ? undefined : st.tick}><Ionicons name="checkmark-circle" size={20} color="#fff" /></View>}</Pressable>; })}</View>
        {!!presetNote && <Text style={[st.note, { color: colors.emerald, fontWeight: '700' }]}>{presetNote}</Text>}
      </View>}
      <View style={st.card}>
        <SectionTitle icon="business-outline" title="What are you building?" sub="The layout, rooms and rates follow your choice and your plot size." />
        <View style={st.typeGrid}>{TYPE_ORDER.map((type, k) => { const m = BUILDING_TYPES[type], on = (i.type || 'house') === type, [bg, ink] = pastel(k); return <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t(m.label)}: ${t(m.sub)}`} onPress={() => pickType(type)} style={({ pressed }) => [st.typeTile, compactTiles && { paddingHorizontal: 9 }, on && st.typeTileOn, pressed && st.pressed]}>
          <View style={[st.typeIcon, { backgroundColor: on ? 'rgba(255,255,255,0.22)' : bg }]}><BuildingIcon type={type} size={type === 'villa' || type === 'mansion' ? 24 : 21} color={on ? '#fff' : ink} /></View>
          <Text style={[st.typeLabel, { marginTop: 5 }, compactTiles && { fontSize: 12 }, on && { color: '#fff' }]}>{m.label}</Text><Text style={[st.typeSub, on && { color: '#fff', opacity: 0.92 }]}>{m.sub}</Text>
          {on && <View style={st.tick}><Ionicons name="checkmark-circle" size={20} color="#fff" /></View>}
        </Pressable>; })}</View>
        {sizes && <View style={{ gap: 8 }}><Text style={st.label}>Common plot sizes</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{sizes.map((z, k) => { const on = sizeOn === z, dims = `${shown(z.width)} × ${shown(z.depth)} ${unitSuffix}`; return <Pressable key={z.label} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t(z.label)}: ${dims}`} onPress={() => pickSize(z)} style={[st.seg, { flexGrow: 1, flexBasis: 120, alignItems: 'center' }, on && st.segOn]}>
            <PlotSizeArt type={i.type || 'house'} width={z.width} depth={z.depth} rank={k} of={sizes.length} color={on ? colors.green : pastel(k)[1]} />
            <Text style={[st.segText, { textAlign: 'center' }, on && { color: colors.green }]}>{z.label}</Text><Text style={st.note}>{dims}</Text></Pressable>; })}</View>
          <Text style={st.note}>{sizeOn?.margins ? 'Side and rear margins are set to 0, as for a shop in a row. Change them below if yours differ.' : 'Frontage × depth. Pick one, or type your own size below.'}</Text></View>}
      </View>
      <View style={st.card}>
        <SectionTitle icon="location-outline" title="Start with your plot" sub="Tell us what you are building on." />
        <View style={{ gap: 6 }}><Text style={st.label}>Project name</Text><TextInput accessibilityLabel={t('Project name')} value={i.name} onChangeText={v => set('name', v)} style={st.inputBox2} placeholderTextColor={colors.muted} /></View>
        <View style={st.rowBetween}><Text style={[st.label, { flexShrink: 1 }]}>Plot measurements</Text><View style={st.unitBox}>{([['ft', 'Feet'], ['m', 'Metres']] as const).map(([unit, label]) => { const on = i.unit === unit; return <Pressable key={unit} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => set('unit', unit)} style={[st.unit, on && st.tabOn]}><Text style={[st.unitText, on && { color: '#fff' }]}>{label}</Text></Pressable>; })}</View></View>
        {!irregular ? <View style={{ flexDirection: 'row', gap: 12 }}>{dimension('Frontage width', 'width')}{dimension('Plot depth', 'depth')}</View> : shapeKind === 'cut' || shapeKind === 'notch' ? <>
          <View style={{ flexDirection: 'row', gap: 12 }}>{dimension('Frontage (road side)', 'width')}{side('Plot depth', 'depth')}</View>
          {cornerPick}
          {shapeKind === 'cut' ? <View style={{ flexDirection: 'row', gap: 12 }}>{side('Cut along front / rear', 'a')}{side('Cut along the side', 'b')}</View> : <View style={{ flexDirection: 'row', gap: 12 }}>{side('Notch width', 'w')}{side('Notch depth', 'd')}</View>}
          <Text style={st.note}>{shapeKind === 'cut' ? 'A corner cut off on the slant, as at a road junction: how far the cut runs along the front (or rear) and along the side.' : 'An L-shaped plot: the bite out of one corner, its width across the plot and its depth from the front or rear.'} Left and right are as you stand in the plot facing the road. Each boundary keeps the margin of the side it faces; the house is laid out in the largest rectangle that fits inside the margins.</Text>
          {!!outlineProblem && <Text style={[st.note, { color: colors.danger }]}>{outlineProblem}</Text>}
        </> : <>
          <View style={{ flexDirection: 'row', gap: 12 }}>{dimension('Frontage (road side)', 'width')}{side('Rear width', 'rear')}</View>
          <View style={{ flexDirection: 'row', gap: 12 }}>{side('Left side', 'left')}{side('Right side', 'right')}</View>
          <View style={st.rowBetween}><Text style={[st.label, { flex: 1 }]}>Square to the road</Text><Segments value={i.shape && i.shape.kind !== 'cut' && i.shape.kind !== 'notch' ? i.shape.square ?? 'left' : 'left'} options={[{ value: 'left', label: 'Left corner' }, { value: 'right', label: 'Right corner' }]} onChange={v => setShape({ square: v })} /></View>
          <Text style={st.note}>Enter the four boundary lengths from your sale deed or survey sketch. Left and right are as you stand in the plot facing the road, the same as the margins below. One front corner is taken as square to the road; the house is laid out in the largest rectangle that fits inside the margins.</Text>
          {!!outlineProblem && <Text style={[st.note, { color: colors.danger }]}>{outlineProblem}</Text>}
        </>}
        {/* The plot as entered: its proportions, the side the road is on, and its area. */}
        <View style={st.areaBox}><View style={st.areaArt}><PlotSketch width={i.width} depth={i.depth} facing={i.facing} ink={colors.green} size={compact ? 84 : 98} /></View><View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text numberOfLines={1} adjustsFontSizeToFit style={st.areaMain}>{outlineProblem ? '—' : `${(Math.round(plotArea * 10) / 10).toLocaleString('en-IN')} sq ft`}</Text><Text style={st.note}>{shapeKind === 'four' ? 'Plot area from the four sides' : shapeKind === 'cut' ? 'Frontage × depth less the corner cut' : shapeKind === 'notch' ? 'Frontage × depth less the notch' : 'Plot area = frontage × depth'}</Text>
          <View style={[st.chipRow, { marginTop: 5 }]}><View style={st.areaChip}><Text style={st.pillText}>{sqftToSqyd(plotArea).toFixed(1)} sq yd</Text></View><View style={st.areaChip}><Text style={st.pillText}>{sqftToSqm(plotArea).toFixed(1)} sq m</Text></View></View></View></View>
        <View style={{ gap: 8 }}><Text style={st.label}>Road / plot facing</Text><View style={{ flexDirection: 'row', gap: 8 }}>{FACINGS.map(f => <Pressable key={f} accessibilityRole="button" accessibilityState={{ selected: i.facing === f }} onPress={() => set('facing', f)} style={[st.facing, i.facing === f && st.facingOn]}><View style={[st.facingIcon, i.facing === f && { backgroundColor: 'rgba(255,255,255,0.22)', backgroundImage: 'none' }]}><Ionicons name={f === 'North' ? 'arrow-up' : f === 'South' ? 'arrow-down' : f === 'East' ? 'arrow-forward' : 'arrow-back'} size={18} color={i.facing === f ? '#fff' : colors.green} /></View><Text style={[st.facingText, i.facing === f && { color: '#fff' }]}>{f}</Text></Pressable>)}</View><Text style={st.note}>Width is the frontage. Depth runs from the road to the rear.</Text></View>
      </View>
      <View style={st.card}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><Text style={[st.h2, { flexShrink: 1 }]}>Open margins / setbacks</Text><View style={st.pill}><Text style={st.pillText}>User inputs</Text></View></View><Text style={st.sub}>Enter site-specific margins; these are not local approval rules.</Text>
        {/* Each box sits on its own side of the plot. The road is at the top, so left and right are as seen facing it. */}
        <View style={st.margins}><View style={st.marginEnd}>{dimension('Front', 'front')}</View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>{dimension('Left', 'left')}<MarginSketch ink={colors.green} size={compact ? 76 : 96} />{dimension('Right', 'right')}</View>
          <View style={st.marginEnd}>{dimension('Rear', 'rear')}</View></View>
      </View>
      <View style={[st.infoBox, { alignItems: 'center' }]}><View style={st.headBubble}><Ionicons name="compass-outline" size={22} color="#fff" /></View><View style={{ flex: 1 }}><Text style={st.label}>Vastu checks are required</Text><Text style={st.note}>Room positions follow the compass, whatever the road facing.</Text></View></View>
    </>}
    {step === 1 && <>
      <View style={st.card}>
        <SectionTitle icon="color-palette-outline" title="Choose a house style" sub={`${meta.label} · ${ARCH_STYLES[i.arch || 'contemporary'].label}`} />
        <View style={st.typeGrid}>{STYLE_ORDER.map((a, k) => { const on = (i.arch || 'contemporary') === a, s = ARCH_STYLES[a], [bg, ink] = pastel([2, 0, 4][k]); return <Pressable key={a} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t(s.label)}: ${t(s.sub)}`} onPress={() => pickArch(a)} style={({ pressed }) => [st.presetTile, on && st.typeTileOn, pressed && st.pressed]}>
          <View style={[st.presetArt, { backgroundColor: on ? 'rgba(255,255,255,0.2)' : bg }]}><StyleArt arch={a} ink={on ? '#FF9F5A' : ink} width={compactTiles ? 74 : 84} /></View>
          <View style={st.presetText}><Text style={[st.typeLabel, { textAlign: 'center' }, compactTiles && { fontSize: 12 }, on && { color: '#fff' }]}>{s.label}</Text><Text style={[st.typeSub, { textAlign: 'center' }, on && { color: '#fff', opacity: 0.92 }]}>{s.sub}</Text></View>
          {on && <View style={st.tick}><Ionicons name="checkmark-circle" size={20} color="#fff" /></View>}
        </Pressable>; })}</View>
        <Text style={st.note}>Modern opens the kitchen to the dining area and widens the windows; old / traditional adds a verandah and an open courtyard; present-day keeps balanced, separate rooms. Colours in the drawing follow the style.</Text>
      </View>
      <View style={st.card}>
        <SectionTitle icon="bed-outline" title="Make room for your life" sub="Choose floors and rooms for your concept." />
        <Stepper icon="layers-outline" k={0} label="Floors" hint={i.levels === 1 ? 'Ground floor only' : `Ground + ${i.levels - 1}`} value={Math.min(i.levels, maxLevels)} min={1} max={maxLevels} onChange={v => set('levels', v)} />
        {showBeds && <Stepper icon="bed-double-outline" k={1} label={roomsLabel} hint={roomsHint} value={Math.min(i.bedrooms, maxBeds)} min={1} max={maxBeds} onChange={v => set('bedrooms', v)} />}
        {showBaths && <Stepper icon="shower" k={2} label="Bathrooms" hint={program ? 'In the whole building' : 'Per floor'} value={i.bathrooms} min={1} max={program ? 12 : 4} onChange={v => set('bathrooms', v)} />}
        {(i.type || 'house') === 'house' && <Toggle icon="ruler-square" k={3} label="Set my own room sizes" hint={i.customSizes ? 'The plan is drawn from the sizes you enter below' : 'Off: an automatic Vastu layout fills the plot'} value={!!i.customSizes} onChange={v => setI(old => ({ ...old, customSizes: v, program: undefined }))} />}
        {program && !!i.program?.length && <Text style={st.note}>Your edited room list is kept. Press “Suggest again” below to rebuild it from these choices.</Text>}
      </View>
      <View style={st.card}>
        <SectionTitle icon="star-outline" title="Everyday essentials" />
        <Toggle icon="car-outline" k={2} label="Car parking" hint={program ? 'A car porch or parking at the front' : 'Outdoor bay; needs a 15 ft front margin'} value={i.parking} onChange={v => set('parking', v)} />
        {homeLike && program && <>
          <Toggle icon="balcony" k={3} label={i.levels > 1 ? 'Balcony upstairs' : 'Sit-out at the front'} hint={i.levels > 1 ? 'Facing the road, off the family lounge' : 'A covered seating space by the entrance'} value={i.levels > 1 ? i.balcony !== false : !!i.balcony} onChange={v => setOption('balcony', v)} />
          {i.type !== 'villa' && <Toggle icon="washing-machine" k={0} label="Utility / wash area" hint="Beside the kitchen, for the washing machine and drying" value={!!i.utilityRoom} onChange={v => setOption('utilityRoom', v)} />}
          {i.levels === 1 ? <Toggle icon="stairs-up" k={4} label="Stairs to the roof terrace" hint="Use the terrace now, build on it later" value={!!i.terraceStairs} onChange={v => setOption('terraceStairs', v)} />
            : <Toggle icon="home-floor-g" k={1} label="Duplex" hint="Family bedrooms upstairs, a guest bedroom downstairs" value={!!i.duplex} onChange={v => setOption('duplex', v)} />}
        </>}
        {homeLike && !program && <Text style={st.note}>Stairs and an upstairs balcony come with extra floors. Turn on “Set my own room sizes” for a utility area, a sit-out, stairs to the terrace or a duplex.</Text>}
      </View>
      {!i.plotId && <View style={st.card}>
        <SectionTitle icon="resize-outline" title="Plot size check" sub={irregular ? `Your plot: ${plotLabel(i)}. The suggestion is a rectangular plot.` : `Your plot: ${i.width} × ${i.depth} ft (frontage × depth)`} />
        <View style={st.areaBox}><View style={st.areaArt}><PlotSketch width={i.width} depth={i.depth} facing={i.facing} ink={colors.green} size={72} /></View>
          <Pressable accessibilityRole="button" onPress={findPlot} style={({ pressed }) => [st.findBtn, pressed && st.pressed]}><Ionicons name="search-outline" size={18} color={colors.green} /><Text style={[st.outlineText, { flexShrink: 1, textAlign: 'center' }]}>Smallest plot for these rooms</Text></Pressable></View>
        {plotHint === 'none' && <Text style={st.note}>No plot up to 300 × 400 ft fits these rooms with these margins. Reduce rooms or margins.</Text>}
        {plotHint && plotHint !== 'none' && <View style={st.rowBetween}><Text style={[st.label, { flex: 1 }]}>{plotHint.width} × {plotHint.depth} ft · {(plotHint.width * plotHint.depth).toLocaleString('en-IN')} sq ft</Text>
          <Pressable accessibilityRole="button" onPress={() => { setI(old => ({ ...old, width: plotHint.width, depth: plotHint.depth, shape: undefined, program: undefined })); setPlotHint(null); }} style={st.smallBtn}><Text style={st.smallBtnText}>Use this size</Text></Pressable></View>}
      </View>}
      {program && <RoomsEditor input={i} onChange={p => setI(old => ({ ...old, program: p }))} />}
      {busy && <View style={st.infoBox}><ActivityIndicator size="small" color={colors.green} /><Text style={[st.note, { flex: 1 }]}>Checking that your rooms fit…</Text></View>}
      {plan && !busy && <FitNotice plan={plan} input={i} onUse={useOption} onApply={alt => setI(old => ({ ...old, bedrooms: alt.bedrooms, bathrooms: alt.bathrooms, utility: alt.utility, parking: alt.parking }))} />}
      <View style={[st.infoBox, { alignItems: 'center' }]}><View style={st.headBubble}><Ionicons name="shield-checkmark-outline" size={22} color="#fff" /></View><View style={{ flex: 1 }}><Text style={st.label}>Vastu checks are required</Text><Text style={st.note}>SE kitchen · SW master bedroom. Checks cover the listed traditional placement rules. An architect must review the full design before construction.</Text></View></View>
    </>}
    {step === 2 && <>
      <View style={st.card}>
        <SectionTitle icon="wallet-outline" title="Plan a comfortable budget" sub="Edit every rate to match your assumptions." />
        <Text style={st.label}>Construction quality</Text>
        <View style={st.typeGrid}>{(['economy', 'standard', 'premium'] as Quality[]).map(q => { const on = i.quality === q, [icon, k] = QUALITY_LOOK[q], [bg, ink] = pastel(k); return <Pressable key={q} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => pickQuality(q)} style={({ pressed }) => [st.qualityTile, on && st.typeTileOn, pressed && st.pressed]}>
          <View style={[st.typeIcon, { backgroundColor: on ? 'rgba(255,255,255,0.22)' : bg }]}><MaterialCommunityIcons name={icon} size={23} color={on ? '#fff' : ink} /></View>
          <Text style={[st.typeLabel, { marginTop: 5 }, compactTiles && { fontSize: 12 }, on && { color: '#fff' }]}>{q[0].toUpperCase() + q.slice(1)}</Text><Text style={[st.typeSub, on && { color: '#fff', opacity: 0.92 }]}>{`${inr(suggestedRate(i, q))}/${t('ft')}²`}</Text>
          {on && <View style={st.tick}><Ionicons name="checkmark-circle" size={20} color="#fff" /></View>}
        </Pressable>; })}</View>
        <Text style={st.note}>Illustrative rates • editable, not live quotations</Text>
        <MoneyRow key={`rate-${i.quality}`} icon="hammer-wrench" k={4} label="Construction rate / sq ft" value={i.rate} suffix="₹ / ft²" onChange={n => set('rate', n)} />
        <MoneyRow icon="map-marker-radius-outline" k={3} label="Land cost" value={i.land} suffix="₹" onChange={n => set('land', n)} />
        <MoneyRow icon="fence" k={2} label="External works" value={i.external} suffix="₹" onChange={n => set('external', n)} />
        <MoneyRow icon="lamp-outline" k={1} label="Interiors allowance" value={i.interiors} suffix="₹" onChange={n => set('interiors', n)} />
        <MoneyRow icon="umbrella-outline" k={0} label="Contingency" value={i.contingency} suffix="%" onChange={n => set('contingency', n)} />
        <MoneyRow strong icon="wallet-outline" k={0} label="Your total budget" value={i.budget} suffix="₹" onChange={n => set('budget', n)} />
        <Text style={st.note}>Include your land cost if it is entered above.</Text>
      </View>
      {est && <View style={st.hero}><View style={st.orbA} /><View style={st.orbB} />
        <View style={st.header}><View style={{ flex: 1, minWidth: 0 }}><Text style={st.darkLabel}>{busy ? 'Indicative total budget · updating…' : 'Indicative total budget'}</Text><Text style={[st.darkValue, { fontSize: 32, lineHeight: 40 }]}>{lakh(est.total)}</Text><Text style={st.darkNote}>{est.sqft} sq ft gross built-up · {inr(i.rate)} / sq ft · {i.levels} level{i.levels > 1 ? 's' : ''}</Text></View><View style={st.glassIcon}><Ionicons name="calculator-outline" size={20} color="#fff" /></View></View>
        {/* Where the total comes from */}
        <View style={st.costBar}>{costParts(est).map(([label, amount, color]) => <View key={label} style={{ flexGrow: amount, flexBasis: 0, minWidth: 4, backgroundColor: color }} />)}</View>
        <View style={{ gap: 7 }}>{costParts(est).map(([label, amount, color]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} /><Text style={st.costText}>{label}</Text><Text numberOfLines={1} style={st.costAmount}>{lakh(amount)}</Text></View>)}</View>
        {i.budget > 0 && <View style={st.verdict}><Ionicons name={est.vsBudget >= 0 ? 'checkmark-circle' : 'alert-circle'} size={20} color={est.vsBudget >= 0 ? '#187D68' : '#C2334D'} /><Text style={[st.verdictText, { color: est.vsBudget >= 0 ? '#187D68' : '#C2334D' }]}>{est.vsBudget >= 0 ? `${lakh(est.vsBudget)} within your budget` : `${lakh(-est.vsBudget)} over your budget`}</Text></View>}
      </View>}
      <View style={st.infoBox}><View style={st.headBubble}><Ionicons name="document-text-outline" size={20} color="#fff" /></View><Text style={[st.note, { flex: 1 }]}>The estimate uses gross footprint × levels × your rate, then adds external works, interiors and contingency. Land is separate. Verify labour, material, approvals and tax scope with your contractor.</Text></View>
    </>}
    {!!error && <Text style={st.error}>{error}</Text>}
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Pressable accessibilityRole="button" onPress={step === 0 ? onBack : () => setStep(step - 1)} style={st.outline}><Text style={st.outlineText}>{step === 0 ? 'Cancel' : 'Back'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={next} style={[st.primary, { flex: 2, marginTop: 0 }]}><Text style={st.primaryText}>{step === 2 ? (editing ? 'Update plan' : 'Create Vastu concept') : 'Continue'}</Text><Ionicons name={step === 2 ? (editing ? 'checkmark' : 'sparkles-outline') : 'arrow-forward'} size={18} color="#fff" /></Pressable>
    </View>
  </Screen>;
}

// The settings that shape the generated layout: when they change, a design edited from the old layout no longer matches it.
// Older designs are compared the way they open now (normalizeInput), so a retired option does not make them look out of date.
const layoutKey = (raw: PlanInput) => { const i = normalizeInput(raw); return JSON.stringify([i.width, i.depth, i.shape, i.facing, i.front, i.rear, i.left, i.right, i.levels, i.bedrooms, i.bathrooms, i.parking, i.utility, i.style, i.type, i.arch, i.customSizes, i.program]); };

function ProjectView({ input: initial, doc: initialDoc, id, dirty, tab, onTab, onEdit, onBack, onSaved }: { input: PlanInput; doc?: PlanDoc; id?: string; dirty: boolean; tab: number; onTab: (t: number) => void; onEdit: (input: PlanInput, doc: PlanDoc | undefined, tab: number, unsaved: boolean) => void; onBack: () => void; onSaved: (id: string, doc: PlanDoc | undefined, input: PlanInput) => void }) {
  const [doc, setDoc] = useState(initialDoc), [editing, setEditing] = useState<{ doc: PlanDoc; mode: '2d' | '3d' } | null>(null);
  const [input, setInput] = useState(initial), [floorIndex, setFloor] = useState(0), [saved, setSaved] = useState(!!id && !dirty), [message, setMessage] = useState(dirty && id ? 'You have changes that are not saved yet. Press “Update project” to keep them.' : ''), [loan, setLoan] = useState({ pct: 70, rate: 9, years: 20 });
  const [card, setCard] = useState<{ doc: PlanDoc; info: CardInfo; channel: string } | null>(null), cardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardChannel = `planner-card-${useId()}`;
  // A layout the person chose from the solver, while it still fits this plot and these rooms; otherwise the planner's own.
  const chosen = useMemo(() => solvedPlan(input), [input]), plan = useMemo(() => chosen ?? buildPlan(input), [chosen, input]);
  const est = useMemo(() => estimate(input, plan), [input, plan]);
  const passed = plan.checks.filter(c => c.status === 'pass').length, applicable = plan.checks.filter(c => c.status !== 'na').length, failed = plan.checks.filter(c => c.status === 'fail').length, warned = plan.checks.filter(c => c.status === 'warn').length, allPass = failed + warned === 0;
  const floor = plan.floors[Math.min(floorIndex, plan.floors.length - 1)];
  const auth = useBuyerAuth();
  // Saves on this device, and in the buyer's account when signed in. A copy changed on another device is never overwritten.
  async function save() {
    let p: Project, note = 'Project saved on this device.';
    try { p = await saveProject(input, id, doc ?? null); } catch (e) { setMessage((e as Error).message); return; }
    if (auth.signedIn) {
      try { const version = await saveCloudPlan(await auth.getToken(), p); p = await saveProject(input, p.id, doc ?? null, version); note = 'Saved on this device and in your iSmart account.'; }
      catch (e) { note = e instanceof ApiError && e.status === 409 ? 'Saved on this device. The copy in your account was changed on another device, so it was left as it is. To get that copy, go back and open it under “In your iSmart account”. This one is then kept as a separate project.' : `Saved on this device. Your account copy was not updated: ${e instanceof Error ? e.message : 'try again later.'}`; }
    }
    setSaved(true); setMessage(note); onSaved(p.id, doc, input);
  }
  // Share: a picture with the iSmart Realty logo, the 3D view and the 2D plan of every floor (the edited design if there is
  // one), sent with the summary and an invitation to the app. If the picture cannot be made, the text alone is shared.
  const shareText = () => `${summaryText(input, plan, est)}\n\n${PROMO}`;
  const endCard = () => { if (cardTimer.current) clearTimeout(cardTimer.current); cardTimer.current = null; setCard(null); };
  async function shareTextOnly(note: string) { endCard(); try { await Share.share({ message: shareText() }); setMessage(note); } catch { setMessage('Sharing is not available on this device.'); } }
  function share() {
    if (card) return;
    const design = doc ?? planToDoc(plan, input), level = input.levels === 1 ? 'Ground floor' : `G + ${input.levels - 1}`;
    const info: CardInfo = {
      title: input.name || 'My home design',
      subtitle: `${plan.program ? typeMeta.label : `${input.bedrooms} BHK`} · ${styleLabel} · ${level} · ${plotLabel(input)} ${input.facing}-facing${input.city ? ` · ${input.city}` : ''}`,
      facts: [[`Built-up, ${plan.floors.length > 1 ? 'all floors' : 'one floor'}`, `${Math.round(plan.grossBuiltUp).toLocaleString('en-IN')} sq ft`], ['Estimated total', lakh(est.total)], ['Vastu checks passed', `${passed} of ${applicable}`]],
    };
    setMessage('Preparing your design picture…');
    setCard({ doc: design, info, channel: cardChannel });
    cardTimer.current = setTimeout(() => void shareTextOnly('The picture took too long, so the summary was shared as text.'), 45000);
  }
  const onCardImage = useCallback(async (image: string) => {
    endCard();
    try {
      const how = await shareDesign(image, input.name || 'My home design', shareText());
      setMessage(how === 'downloaded' ? 'Design picture downloaded. Attach it to your message to share it.' : how === 'text' ? 'Shared as text. Update the app to share the design picture.' : '');
    } catch { setMessage('Sharing is not available on this device.'); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, plan, est]);
  const onCardError = useCallback(() => void shareTextOnly('The design picture could not be made on this device, so the summary was shared as text.'),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [input, plan, est]);
  useEffect(() => () => { if (cardTimer.current) clearTimeout(cardTimer.current); }, []);
  const quality = (q: Quality) => { setInput(old => ({ ...old, quality: q, rate: suggestedRate(old, q) })); setSaved(false); };
  const useOption = useCallback((next: PlanInput) => { setInput(next); setSaved(false); setMessage('Layout applied. Press “Update project” to keep it.'); }, []);
  // The solver's layout, or back to the planner's own (undefined). The card asks first when there is an edited design.
  const useSolved = useCallback((solved: PlanInput['solved']) => { setInput(old => ({ ...old, solved })); setDoc(undefined); setSaved(false); setMessage('Layout applied. Press “Update project” to keep it.'); }, []);
  const typeMeta = BUILDING_TYPES[input.type || 'house'], styleLabel = ARCH_STYLES[input.arch || 'contemporary'].label;
  const tl = useMemo(() => timeline(plan), [plan]), mats = useMemo(() => materials(plan), [plan]);
  const loanAmount = Math.round(est.total * loan.pct / 100), pay = emi(loanAmount, loan.rate, loan.years);
  const toggleStep = (key: string) => { setInput(old => { const done = old.checklist || []; return { ...old, checklist: done.includes(key) ? done.filter(k => k !== key) : [...done, key] }; }); setSaved(false); };
  const maxShare = Math.max(...est.shares.map(s => s.amount));
  const docStale = !!doc?.source && layoutKey(doc.source) !== layoutKey(input);
  const docRooms = doc ? doc.floors.reduce((n, f) => n + f.rooms.filter(r => !r.outdoor).length, 0) : 0, docArea = doc ? doc.floors.reduce((n, f) => n + floorAreas(f).indoor, 0) : 0, docItems = doc ? doc.floors.reduce((n, f) => n + f.items.length, 0) : 0;
  if (editing) return <PlanEditor doc={editing.doc} mode={editing.mode} title={input.name} onCancel={() => setEditing(null)} onDone={d => { setDoc(d); setEditing(null); setSaved(false); setMessage('Design updated. Press “Update project” to keep it.'); }} />;
  return <View style={{ flex: 1 }}><Screen>
    <View style={st.headCard}><Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={onBack} style={st.iconBtn}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <View style={st.headBubble}><Ionicons name="home" size={20} color="#fff" /></View>
      <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" numberOfLines={1} style={st.h1}>{input.name}</Text><Text style={st.sub}>{input.city ? input.city + ' · ' : ''}{plotLabel(input)}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Edit plot and rooms')} onPress={() => onEdit(input, doc, tab, !saved)} style={st.iconBtn}><Ionicons name="create-outline" size={20} color={colors.ink} /></Pressable></View>
    <View style={st.tabs}>{TABS.map((label, k) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => onTab(k)} style={[st.tab, tab === k && st.tabOn]}><Ionicons name={(['grid-outline', 'wallet-outline', 'compass-outline', 'document-text-outline'] as const)[k]} size={15} color={tab === k ? '#fff' : colors.muted} /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[st.tabText, { flexShrink: 1 }, tab === k && { color: '#fff', fontWeight: '800' }]}>{label}</Text></Pressable>)}</View>

    {tab === 0 && <>
      <View style={st.hero}><View style={st.orbA} /><View style={st.orbB} /><View style={st.heroBadge}><Ionicons name={allPass ? 'shield-checkmark' : 'alert-circle'} size={13} color="#fff" /><Text style={st.heroBadgeText}>{allPass ? 'VASTU CHECKS PASSED' : 'VASTU REVIEW NEEDED'}</Text></View><Text style={st.heroTitle}>{input.levels === 1 ? 'Ground floor' : 'G + ' + (input.levels - 1)} · {plan.program ? typeMeta.label : `${input.bedrooms} BHK`} concept</Text><Text style={st.heroSub}>{styleLabel} style · {input.facing}-facing · {Math.round(plan.footprint).toLocaleString('en-IN')} sq ft per level · {lakh(est.total)} all-in</Text></View>
      <View style={{ flexDirection: 'row', gap: 10 }}>{[[Math.round(plan.plotArea).toLocaleString('en-IN'), 'Plot area', 'sq ft'], [Math.round(plan.footprint).toLocaleString('en-IN'), 'Buildable / level', 'sq ft'], [Math.round(plan.grossBuiltUp).toLocaleString('en-IN'), 'Built-up, all levels', 'sq ft']].map(([v, l, u], k) => <View key={l} style={[st.stat, tile(k)]}><Text style={st.statValue}>{v}</Text><Text style={st.note}>{l}</Text><Text style={st.note}>{u}</Text></View>)}</View>
      {plan.floors.length > 1 && <View style={{ flexDirection: 'row', gap: 8 }}>{plan.floors.map((f, k) => <Pressable key={f.label} accessibilityRole="button" onPress={() => setFloor(k)} style={[st.seg, floorIndex === k && st.segOn]}><Text style={[st.segText, floorIndex === k && { color: colors.green }]}>{f.label}</Text></Pressable>)}</View>}
      <View style={st.card}><FloorPlan plan={plan} input={input} floor={floor} /><Text style={st.note}>{`${floor.label}: ${Math.round(floor.area.gross)} sq ft gross = ${Math.round(floor.area.usable)} rooms + ${Math.round(floor.area.circulation)} circulation + ${Math.round(floor.area.walls)} walls`}</Text><Text style={st.note}>Compass-aligned concept · not a construction drawing</Text></View>
      <Segments value={input.arch || 'contemporary'} options={STYLE_ORDER.map(a => ({ value: a, label: ARCH_STYLES[a].label }))} onChange={a => { setInput(old => ({ ...old, arch: a, style: a === 'modern' ? 'open' : 'balanced', rate: suggestedRate({ ...old, arch: a }, old.quality) })); setSaved(false); }} />
      <View style={st.card}><SectionTitle icon="brush-outline" title={doc ? 'Your edited design' : 'Edit in 2D, look around in 3D'} sub={doc ? `${doc.floors.length} floor${doc.floors.length > 1 ? 's' : ''} · ${docRooms} rooms · ${Math.round(docArea).toLocaleString('en-IN')} sq ft${docItems ? ` · ${docItems} furniture pieces` : ''}` : 'Move walls, resize rooms, add doors, windows and furniture'} />
        {docStale && <View style={st.infoBox}><Ionicons name="alert-circle-outline" size={18} color={colors.muted} /><Text style={[st.note, { flex: 1 }]}>The plot or rooms changed after you edited this design. Start again from the new layout, or keep editing your own.</Text></View>}
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Pressable accessibilityRole="button" onPress={() => setEditing({ doc: doc ?? planToDoc(plan, input), mode: '2d' })} style={[st.primary, { flex: 1, minWidth: 150 }]}><Ionicons name="create-outline" size={18} color="#fff" /><Text style={st.primaryText}>{doc ? 'Open the editor' : 'Open 2D editor'}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setEditing({ doc: doc ?? planToDoc(plan, input), mode: '3d' })} style={[st.outline, { minWidth: 150 }]}><Ionicons name="cube-outline" size={18} color={colors.ink} /><Text style={st.outlineText}>View in 3D</Text></Pressable>
          {doc && <Pressable accessibilityRole="button" onPress={() => confirmDiscard('Start again from the layout?', 'Your changes in the editor will be replaced by the current generated layout.', () => { setDoc(undefined); setSaved(false); setMessage('Edited design removed. Press “Update project” to keep this.'); })} style={[st.outline, { minWidth: 150 }]}><Ionicons name="refresh-outline" size={18} color={colors.ink} /><Text style={st.outlineText}>Start again</Text></Pressable>}
        </View></View>
      {!plan.issues.some(x => x.level === 'error') && <VariantPicker input={input} solved={!!chosen} onPick={v => { setInput(old => ({ ...old, variant: v, solved: undefined })); setSaved(false); }} />}
      <FitNotice plan={plan} input={input} onUse={useOption} onApply={alt => { setInput(old => ({ ...old, bedrooms: alt.bedrooms, bathrooms: alt.bathrooms, utility: alt.utility, parking: alt.parking })); setSaved(false); }} />
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="apps-outline" title="Spaces in this plan" /><Text style={st.note}>Clear size inside walls</Text></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{floor.rooms.filter(r => r.kind !== 'open').map((r, k) => <View key={r.id} style={[st.space, tile(k)]}><Text style={st.label}>{r.name}</Text><Text style={st.note}>{dim(r.inner.w, r.inner.h)} · {sqftOf(r.inner.w, r.inner.h)}</Text></View>)}</View></View>
      <SolverLayout input={input} plan={plan} solved={!!chosen} edited={!!doc} onUse={useSolved} />
      <View style={st.infoBox}><Ionicons name="information-circle-outline" size={18} color={colors.muted} /><Text style={[st.note, { flex: 1 }]}>Checks cover the listed traditional placement rules. An architect must review the full design before construction.</Text></View>
    </>}

    {tab === 1 && <>
      <View style={st.hero}><View style={st.orbA} /><View style={st.orbB} /><View style={{ gap: 4 }}><Text style={st.darkLabel}>HOME CONSTRUCTION BUDGET</Text><Text style={st.darkValue}>{lakh(est.subtotal)}</Text><Text style={st.darkNote}>Planning range {lakh(est.buildRange[0])} – {lakh(est.buildRange[1])}</Text><Text style={st.darkNote}>Illustrative ±12% range · land excluded</Text></View></View>
      <View style={{ flexDirection: 'row', gap: 10 }}>{[[String(Math.round(est.sqft)), 'Gross built-up ft²'], [inr(input.rate), 'Rate / sq ft'], [`${input.contingency}%`, 'Contingency']].map(([v, l], k) => <View key={l} style={[st.stat, tile(k)]}><Text style={st.statValue}>{v}</Text><Text style={st.note}>{l}</Text></View>)}</View>
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="pie-chart-outline" title="Where your money goes" /><View style={st.pill}><Text style={st.pillText}>Illustrative</Text></View></View><View style={{ alignItems: 'center' }}><Donut slices={est.shares} center={lakh(est.construction)} sub="construction" /></View>
        {est.shares.map(s => <View key={s.label} style={{ gap: 4 }}><View style={st.rowBetween}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}><View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: s.color }} /><Text style={st.label}>{s.label} <Text style={st.note}>{s.pct}%</Text></Text></View><Text style={st.label}>{inr(s.amount)}</Text></View><View style={st.bar}><View style={{ width: `${Math.max(4, s.amount / maxShare * 100)}%`, height: 4, borderRadius: 2, backgroundColor: s.color }} /></View></View>)}
        <View style={st.divider} />
        {([['Construction', est.construction], ['External works', est.external], ['Interiors allowance', est.interiors], [`Contingency (${input.contingency}%)`, est.contingency], ['Build subtotal', est.subtotal], ['Land cost', est.land]] as [string, number][]).map(([l, v]) => <View key={l} style={st.rowBetween}><Text style={st.sub}>{l}</Text><Text style={st.label}>{inr(v)}</Text></View>)}
        <View style={st.divider} /><View style={st.rowBetween}><Text style={st.h2}>Land + home total</Text><Text style={[st.h2, { color: colors.green }]}>{lakh(est.total)}</Text></View></View>
      <View style={[st.infoBox, { backgroundColor: est.vsBudget >= 0 ? '#E7F6EF' : colors.dangerSoft }]}><Ionicons name={est.vsBudget >= 0 ? 'checkmark' : 'alert-circle-outline'} size={18} color={est.vsBudget >= 0 ? colors.emerald : colors.danger} /><View style={{ flex: 1 }}><Text style={[st.label, { color: est.vsBudget >= 0 ? colors.emerald : colors.danger }]}>{est.vsBudget >= 0 ? `${lakh(est.vsBudget)} within your budget` : `${lakh(-est.vsBudget)} over your budget`}</Text><Text style={st.note}>Your budget: {inr(input.budget)}. The difference is a planning buffer, not a guaranteed saving.</Text></View></View>
      <View style={st.rowBetween}><SectionTitle icon="layers-outline" title="Compare quality options" /></View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{(['economy', 'standard', 'premium'] as Quality[]).map(q => { const e = estimate(input, plan, suggestedRate(input, q)); return <Pressable key={q} accessibilityRole="button" accessibilityState={{ selected: input.quality === q }} onPress={() => quality(q)} style={[st.seg, { flex: 1, alignItems: 'center' }, input.quality === q && st.segOn]}><Text style={st.note}>{q[0].toUpperCase() + q.slice(1)}</Text><Text style={st.statValue}>{lakh(e.total)}</Text><Text style={st.note}>{`${inr(suggestedRate(input, q))}/${t('ft')}²`}</Text></Pressable>; })}</View>
      <Text style={st.note}>Illustrative rates • editable, not live quotations. Totals include land and the allowances you entered. Select an option to recalculate this draft.</Text>
      <View style={st.card}><SectionTitle icon="construct-outline" title="Indicative work stages" />{est.stages.map((s, k) => <View key={s.label} style={st.rowBetween}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}><View style={st.stageNo}><Text style={st.note}>{String(k + 1).padStart(2, '0')}</Text></View><Text style={[st.label, { flex: 1 }]}>{s.label}</Text></View><Text style={st.label}>{lakh(s.amount)}</Text></View>)}<Text style={st.note}>Illustrative planning allocation; the contract determines actual payments, tax and work scope.</Text></View>
      <View style={st.card}><SectionTitle icon="calculator-outline" title="Home loan EMI" sub="Estimate your monthly instalment" />
        <View style={{ flexDirection: 'row', gap: 10 }}><Num label="Loan (% of total)" value={loan.pct} suffix="%" onChange={n => setLoan(o => ({ ...o, pct: Math.min(100, n) }))} /><Num label="Interest / year" value={loan.rate} suffix="%" onChange={n => setLoan(o => ({ ...o, rate: Math.min(30, n) }))} /><Num label="Years" value={loan.years} onChange={n => setLoan(o => ({ ...o, years: Math.min(40, Math.max(1, n)) }))} /></View>
        <View style={st.emiBox}><Text style={st.darkLabel}>MONTHLY EMI</Text><Text style={st.darkValue}>{inr(pay.monthly)}</Text><Text style={st.darkNote}>Loan {lakh(loanAmount)} · {loan.years} yr at {loan.rate}%</Text></View>
        {([['Total interest', pay.interest], ['Total payable', pay.payable], ['Your own funds', est.total - loanAmount]] as [string, number][]).map(([l, v]) => <View key={l} style={st.rowBetween}><Text style={st.sub}>{l}</Text><Text style={st.label}>{inr(v)}</Text></View>)}
        <Text style={st.note}>Reducing-balance estimate. Actual rate, fees and eligibility depend on your lender.</Text></View>
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="time-outline" title="Build timeline" /><View style={st.pill}><Text style={st.pillText}>About {tl.months} months</Text></View></View>
        {tl.stages.map(s => <View key={s.label} style={{ gap: 5 }}><View style={st.rowBetween}><Text style={[st.label, { flex: 1 }]}>{s.label}</Text><Text style={st.note}>Month {Math.floor(s.from) + 1}–{Math.max(Math.floor(s.from) + 1, Math.ceil(s.from + s.length))}</Text></View><View style={st.bar}><View style={{ marginLeft: `${s.from / tl.months * 100}%`, width: `${s.length / tl.months * 100}%`, height: '100%', borderRadius: 4, backgroundColor: colors.fill }} /></View></View>)}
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
        <View style={{ flex: 1, gap: 3 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><Text style={st.label}>{c.title}</Text><View style={st.pill}><Text style={st.pillText}>{c.tag}</Text></View><View style={[st.pill, { backgroundColor: c.status === 'pass' ? '#E7F6EF' : c.status === 'fail' ? colors.dangerSoft : c.status === 'warn' ? '#FFF1D6' : colors.soft }]}><Text style={[st.pillText, { color: c.status === 'pass' ? colors.emerald : c.status === 'fail' ? colors.danger : c.status === 'warn' ? (isDarkTheme() ? '#F5C26B' : '#9A6200') : colors.muted }]}>{{ pass: 'Passed', fail: 'Failed', warn: 'Review', na: 'Not applicable' }[c.status]}</Text></View></View><Text style={st.note}>{c.detail}</Text></View></View>)}
        <Text style={st.note}>Checks cover the listed traditional placement rules. An architect must review the full design before construction.</Text></View>
      <View style={st.card}><SectionTitle icon="checkmark-done-outline" title="What the check includes" />{['Each room’s zone is worked out from its actual coordinates in the 3 × 3 compass grid of the buildable area, on every floor, and is recalculated when the plot, facing or rooms change.', 'South-east kitchen, south-west main bedroom, bathrooms, stairs, the open centre, and where the entry door actually sits on the road side.', 'Concept entrance placement, bathroom/stair zones and an open central zone where supported.', 'Exact entrance padas, cooking and bed directions, water tanks, septic tank, site slope, structural design and municipal rules require professional review.'].map(line => <View key={line} style={{ flexDirection: 'row', gap: 10 }}><Ionicons name="ellipse" size={6} color={colors.green} style={{ marginTop: 7 }} /><Text style={[st.note, { flex: 1, fontSize: 13 }]}>{line}</Text></View>)}</View>
      <View style={st.infoBox}><Ionicons name="information-circle-outline" size={18} color={colors.muted} /><Text style={[st.note, { flex: 1 }]}>Vastu is a traditional design preference. These selected rules are not a government approval or a promise of health, wealth or other outcomes.</Text></View>
      <Pressable accessibilityRole="button" onPress={() => onEdit(input, doc, tab, !saved)} style={st.outline}><Ionicons name="create-outline" size={18} color={colors.ink} /><Text style={st.outlineText}>Adjust plot & rooms</Text></Pressable>
    </>}

    {tab === 3 && <>
      <View style={st.card}><SectionTitle icon="document-text-outline" title="Project overview" />
        <Text style={st.sub}>{plan.program ? `A ${styleLabel.toLowerCase()} ${typeMeta.label.toLowerCase()} concept${input.city ? ' in ' + input.city : ''} with ${plan.floors.reduce((n, f) => n + f.rooms.filter(r => !r.outside && r.kind !== 'open').length, 0)} spaces sized from your room list, on a ${plotLabel(input)} ${input.facing.toLowerCase()}-facing plot, ${input.levels} level${input.levels > 1 ? 's' : ''}.` : `A ${input.bedrooms}-bedroom concept per floor${input.city ? ' in ' + input.city : ''}, on a ${plotLabel(input)} ${input.facing.toLowerCase()}-facing plot. ${input.levels} level${input.levels > 1 ? 's' : ''} with ${input.bathrooms} bathroom${input.bathrooms > 1 ? 's' : ''} per floor.`}</Text>
        {([['Plot area', `${(Math.round(plan.plotArea * 10) / 10).toLocaleString('en-IN')} sq ft / ${sqftToSqyd(plan.plotArea).toFixed(1)} sq yd / ${sqftToSqm(plan.plotArea).toFixed(1)} sq m`], ['Buildable area (after setbacks)', `${Math.round(plan.build.w * 10) / 10} × ${Math.round(plan.build.h * 10) / 10} ft = ${Math.round(plan.footprint)} sq ft`], ...plan.floors.map(f => [`${f.label} floor area`, `${Math.round(f.area.gross)} sq ft (${Math.round(f.area.usable)} rooms + ${Math.round(f.area.circulation)} circulation + ${Math.round(f.area.walls)} walls)`] as [string, string]), ['Gross built-up', `${Math.round(plan.grossBuiltUp)} sq ft`], ['Open plot area', `${Math.round(plan.openArea)} sq ft`], ['Setbacks (F / R / L / R)', `${Math.round(input.front * 10) / 10} / ${Math.round(input.rear * 10) / 10} / ${Math.round(input.left * 10) / 10} / ${Math.round(input.right * 10) / 10} ft`], ['Facing', input.facing], ['Vastu checks', allPass ? 'Selected rules passed' : `${failed} failed · ${warned} to review`], ['Construction rate', `${inr(input.rate)} / sq ft`], ['Build budget', inr(est.subtotal)], ['Land', inr(est.land)], ['All-in estimate', inr(est.total)]] as [string, string][]).map(([l, v], k) => <View key={l} style={[st.rowBetween, { paddingVertical: 8 }, k > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}><Text style={st.sub}>{l}</Text><Text style={[st.label, { textAlign: 'right', flexShrink: 1 }]}>{v}</Text></View>)}</View>
      <View style={st.card}><View style={st.rowBetween}><SectionTitle icon="checkbox-outline" title="Before you build" /><View style={st.pill}><Text style={st.pillText}>{(input.checklist || []).filter(k => CHECKLIST.some(c => c.key === k)).length} / {CHECKLIST.length}</Text></View></View>
        {CHECKLIST.map(c => { const on = (input.checklist || []).includes(c.key); return <Pressable key={c.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleStep(c.key)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 6 }}><Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.green : colors.muted} /><View style={{ flex: 1 }}><Text style={[st.label, on && { textDecorationLine: 'line-through', color: colors.muted }]}>{c.label}</Text><Text style={st.note}>{c.hint}</Text></View></Pressable>; })}
        <Text style={st.note}>Press “Save project” to keep your progress on this device.</Text></View>
      <View style={st.infoBox}><Ionicons name="information-circle-outline" size={18} color={colors.muted} /><Text style={[st.note, { flex: 1 }]}>Gross concept dimensions include wall and circulation allowances. Final usable room sizes, structure, services, ventilation and local permission must be resolved in working drawings.</Text></View>
    </>}

    {!!message && <Text style={st.ok}>{message}</Text>}
  </Screen>
    <View style={st.dock}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Share the design')} accessibilityState={{ busy: !!card }} disabled={!!card} onPress={share} style={[st.outline, { flex: 0, paddingHorizontal: 18 }, !!card && { opacity: 0.5 }]}><Ionicons name={card ? 'hourglass-outline' : 'share-social-outline'} size={20} color={colors.ink} /></Pressable>
      <Pressable accessibilityRole="button" onPress={save} style={[st.primary, { flex: 1, marginTop: 0 }]}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color="#fff" /><Text style={st.primaryText}>{saved ? 'Update project' : 'Save project'}</Text></Pressable>
    </View>
    {card && <DesignCard doc={card.doc} info={card.info} channel={card.channel} onImage={image => void onCardImage(image)} onError={onCardError} />}
  </View>;
}

// The soft pastel look of the other buyer pages: pill buttons, tinted icon chips, rounded inputs and tiles.
const st = themed(() => StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800', color: colors.ink }, h2: { fontSize: 17, fontWeight: '800', color: colors.ink, letterSpacing: -0.2 },
  sub: { fontSize: 13, color: colors.muted, lineHeight: 19 }, note: { fontSize: 12, color: colors.muted, lineHeight: 17 }, label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 18, gap: 14, borderWidth: 1, borderColor: colors.line, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.ink }, price: { fontSize: 18, fontWeight: '800', color: colors.green },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 12px 24px -12px rgba(214,58,189,0.8)' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  outline: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  outlineText: { color: colors.green, fontWeight: '700', fontSize: 15 },
  smallBtn: { minHeight: 38, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' }, smallBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 }, iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, boxShadow: '0 8px 18px -12px rgba(101,52,220,0.6)', borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }, stepItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.soft, backgroundImage: gradients.soft, alignItems: 'center', justifyContent: 'center' }, stepLabel: { fontSize: 13, color: '#fff', opacity: 0.85 },
  inputBox: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  inputBox2: { minHeight: 48, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.ink, fontSize: 15 },
  input: { flex: 1, color: colors.ink, fontSize: 15, minWidth: 0 }, suffix: { color: colors.muted, fontSize: 12 },
  areaBox: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: colors.soft, backgroundImage: gradients.soft }, areaMain: { fontSize: 21, fontWeight: '800', color: colors.ink },
  seg: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 2 }, segOn: { borderColor: colors.green, backgroundColor: colors.soft, backgroundImage: gradients.soft, boxShadow: '0 8px 18px -12px rgba(101,52,220,0.7)' }, segText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  stepValue: { fontSize: 16, fontWeight: '700', color: colors.ink, minWidth: 16, textAlign: 'center' },
  switch: { width: 46, height: 26, borderRadius: 13, backgroundColor: colors.line, padding: 3, justifyContent: 'center' }, knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  pill: { flexShrink: 0, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.soft, backgroundImage: gradients.soft }, pillText: { fontSize: 11, fontWeight: '700', color: colors.green },
  infoBox: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18, backgroundColor: colors.soft, backgroundImage: gradients.soft, alignItems: 'flex-start' },
  warn: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.dangerSoft, alignItems: 'center' },
  darkLabel: { color: '#fff', opacity: 0.85, fontSize: 11, fontWeight: '700', letterSpacing: 1 }, darkValue: { color: '#fff', fontSize: 26, fontWeight: '800' }, darkNote: { color: '#fff', opacity: 0.9, fontSize: 12 },
  emiBox: { borderRadius: 20, padding: 14, gap: 3, backgroundColor: colors.fill, backgroundImage: gradients.primary },
  tabs: { flexDirection: 'row', padding: 5, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 8px 24px rgba(101,52,220,0.08)' }, tab: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, paddingHorizontal: 4, borderRadius: 999 }, tabOn: { backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 8px 18px -10px rgba(101,52,220,0.8)' }, tabText: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
  stat: { flex: 1, padding: 12, borderRadius: 18, backgroundColor: colors.sage, borderWidth: 1, borderColor: colors.line, gap: 2 }, statValue: { fontSize: 17, fontWeight: '900', color: colors.ink },
  // The wizard's header and its picture tiles
  wizHero: { padding: 16, paddingBottom: 14, gap: 14, borderRadius: 28, overflow: 'hidden', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 16px 36px -10px rgba(101,52,220,0.45)' }, wizArt: { position: 'absolute', right: 10, top: 10 },
  wizBack: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  wizTitle: { color: '#fff', fontSize: 21, lineHeight: 26, fontWeight: '800' }, wizSub: { color: '#fff', opacity: 0.92, fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] }, tick: { position: 'absolute', right: 8, top: 8 },
  presetTile: { width: '31%', flexGrow: 1, padding: 6, paddingBottom: 10, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, presetArt: { alignItems: 'center', paddingTop: 8, paddingBottom: 2, borderRadius: 17 }, presetText: { alignItems: 'center', gap: 1, paddingTop: 8, paddingHorizontal: 2 },
  presetOwn: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  // Spaces step: counters and switches with an icon, and how full the plot is
  choiceRow: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 10, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, choiceOn: { backgroundColor: colors.soft, backgroundImage: gradients.soft, borderColor: 'transparent' },
  countBox: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 3, borderRadius: 999, backgroundColor: colors.soft, backgroundImage: gradients.soft }, countBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }, countMore: { backgroundColor: colors.fill, backgroundImage: gradients.primary },
  fillBox: { gap: 9, padding: 14, borderRadius: 20, backgroundColor: colors.soft, backgroundImage: gradients.soft }, fillBar: { height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.surface }, fillBadge: { minWidth: 50, alignItems: 'center', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 }, fillBadgeText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  // Budget step
  qualityTile: { width: '31%', flexGrow: 1, padding: 11, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 2 },
  moneyBox: { flexDirection: 'row', alignItems: 'center', gap: 4, width: 132, minHeight: 42, paddingHorizontal: 11, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, moneyInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.ink, fontSize: 15, fontWeight: '700', textAlign: 'right' },
  costBar: { flexDirection: 'row', gap: 2, height: 12, borderRadius: 6, overflow: 'hidden' }, costText: { flex: 1, color: '#fff', fontSize: 13 }, costAmount: { flexShrink: 0, color: '#fff', fontSize: 13, fontWeight: '800' },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 16, backgroundColor: '#fff' }, verdictText: { flex: 1, fontSize: 13.5, fontWeight: '800' },
  findBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 50, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.surface },
  typeIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  unitBox: { flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.soft, backgroundImage: gradients.soft }, unit: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999 }, unitText: { fontSize: 13, fontWeight: '700', color: colors.green },
  areaArt: { borderRadius: 18, padding: 4, backgroundColor: colors.surface }, areaChip: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surface },
  facingIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft, backgroundImage: gradients.soft },
  margins: { gap: 10 }, marginEnd: { width: 132, alignSelf: 'center' },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, typeTile: { width: '31.5%', flexGrow: 1, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 3 }, typeTileOn: { backgroundColor: colors.fill, backgroundImage: gradients.primary, borderColor: 'transparent', boxShadow: '0 10px 22px -12px rgba(101,52,220,0.8)' }, typeLabel: { fontSize: 13.5, fontWeight: '800', color: colors.ink }, typeSub: { fontSize: 10.5, color: colors.muted, lineHeight: 14 },
  optionCard: { width: 200, padding: 12, borderRadius: 22, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 6 }, optionPreview: { alignItems: 'center', justifyContent: 'center', padding: 6, borderRadius: 16, backgroundColor: colors.soft, backgroundImage: gradients.soft, minHeight: 120 },
  roomRow: { padding: 11, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, gap: 8 }, miniBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  sizeBox: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 38, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, sizeInput: { flex: 1, color: colors.ink, fontSize: 14, minWidth: 0 },
  addChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1 }, addChipText: { fontSize: 12, fontWeight: '700', color: colors.green },
  ghostBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.green }, ghostText: { fontSize: 12, fontWeight: '700', color: colors.green },
  space: { width: '48%', padding: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sage, gap: 2 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.soft }, divider: { height: 1, backgroundColor: colors.line }, stageNo: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.soft, backgroundImage: gradients.soft, alignItems: 'center', justifyContent: 'center' },
  hero: { padding: 22, borderRadius: 28, gap: 12, overflow: 'hidden', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 16px 36px rgba(101,52,220,0.32)' },
  orbA: { position: 'absolute', right: -40, top: -50, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.14)' },
  orbB: { position: 'absolute', right: 40, bottom: -70, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.09)' },
  heroBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.2)' }, heroBadgeText: { color: '#fff', fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: '#fff', fontSize: 23, fontWeight: '800', lineHeight: 29 }, heroSub: { color: '#fff', opacity: 0.92, fontSize: 13.5, lineHeight: 20 },
  glassTile: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingVertical: 11, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.26)' }, glassIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' }, glassText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  heroBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: '#fff', marginTop: 4 }, heroBtnText: { color: '#6534DC', fontWeight: '800', fontSize: 15 },
  chip: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.soft, backgroundImage: gradients.soft, alignItems: 'center', justifyContent: 'center' },
  progressRow: { flexDirection: 'row', gap: 8 }, progress: { height: 6, borderRadius: 3, backgroundColor: colors.line },
  facing: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, facingOn: { backgroundColor: colors.fill, backgroundImage: gradients.primary, borderColor: 'transparent', boxShadow: '0 10px 22px -12px rgba(101,52,220,0.8)' }, facingText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  // Pastel extras: header card, step bubbles, card icon tiles, info chips and round actions
  heroArt: { position: 'absolute', right: 8, top: 14 },
  // First page: a grid whose cells carry half the gap on each side, so any number of columns lines up with the page edges.
  cells: { flexDirection: 'row', flexWrap: 'wrap', margin: -6 }, cell: { padding: 6 },
  plotCard: { flexGrow: 1, padding: 14, justifyContent: 'space-between' }, plotArt: { width: 108, height: 118, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, plotBtn: { flexDirection: 'row', gap: 7, minHeight: 46 },
  emptyPlans: { alignItems: 'center', gap: 8, paddingVertical: 20, paddingHorizontal: 18, borderRadius: 26, borderWidth: 1.5, borderStyle: 'dashed', borderColor: isDarkTheme() ? '#5B4670' : '#D9C6F7', backgroundColor: colors.soft, backgroundImage: gradients.soft },
  planTile: { flexGrow: 1, padding: 8, borderRadius: 26, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  planArt: { alignItems: 'center', paddingTop: 10, paddingBottom: 4, borderRadius: 20 }, planText: { gap: 5, paddingHorizontal: 6, paddingTop: 10, paddingBottom: 10 }, planName: { fontSize: 14.5, lineHeight: 20, fontWeight: '800', color: colors.ink },
  planCopy: { position: 'absolute', right: 14, top: 14, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface }, planActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingRight: 12, borderRadius: 26, backgroundColor: colors.soft, backgroundImage: gradients.soft, borderWidth: 1, borderColor: colors.line, boxShadow: '0 12px 28px -18px rgba(101,52,220,0.5)' },
  headBubble: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 8px 16px -8px rgba(214,58,189,0.7)' },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 6 },
  stepItem2: { alignItems: 'center', gap: 6, width: 64 },
  stepBubble: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.45)' },
  stepBubbleOn: { backgroundColor: '#fff', borderColor: '#fff' },
  stepBubbleNow: { boxShadow: '0 0 0 5px rgba(255,255,255,0.25)' },
  stepNum: { fontSize: 14, fontWeight: '800', color: '#fff' },
  stepLine: { flex: 1, height: 3, marginTop: 16, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  stepLineOn: { backgroundColor: '#fff' },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardIcon: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  infoChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, maxWidth: '100%' },
  infoChipText: { fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  roundAction: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', gap: 12, paddingLeft: 16, paddingRight: 16, paddingTop: 12, paddingBottom: 14, backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: colors.line, boxShadow: '0 -10px 30px rgba(101,52,220,0.10)' },
  error: { color: colors.danger, fontWeight: '700', fontSize: 13 }, ok: { color: colors.emerald, fontWeight: '700', fontSize: 13 },
}));
