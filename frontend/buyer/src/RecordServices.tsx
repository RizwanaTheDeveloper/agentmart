import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { registerTool, type ToolParam } from '../../shared/register-tools';
import { indianStates } from '../../shared/states';
import { AppText as Text } from './AppText';
import CaseStatusButtons from './CaseStatusButtons';
import CourtSearchCard from './CourtSearchCard';
import Dropdown from './Dropdown';
import FieldLabel from './FieldLabel';
import { t } from './i18n';
import { isDarkTheme } from './palette';
import PlacePicker from './PlacePicker';
import RecordCards from './RecordCards';
import { band, bands, recordTones, type Tone } from './record-tones';
import { restrictionName } from '../../shared/legal-report';
import PlotReport, { type PlotRecord } from './PlotReport';
import { useRecordsClient } from './records-client';
import { registerEnabled, type RegisterToolAnswer } from './register';
import { colors, gradients, themed } from './theme';

// The property record services on the Legal page, as a grid of tiles in two tabs. Each record of the "Before buying" tab
// costs the buyer 3 coins the first time, a land record 37 and a RERA project or agent 5; each is free after that (backend/src/lib/record-views.ts). A tile opens an app screen or one of the government record tools (shared/register-tools.ts).
type Icon = keyof typeof Ionicons.glyphMap;
type Tile = { id: string; label: string; icon: Icon; tone: Tone; help: string } & ({ tool: string; fields?: string[]; need?: string[]; missing?: string; casesOnly?: boolean } | { href: Href });
// fields: the tool's parameters shown, in order; need: those that must be filled in here; missing: what to say when nothing is found.
type ToolTile = Tile & { tool: string; fields?: string[]; need?: string[]; missing?: string; casesOnly?: boolean };
const tabs: { name: string; tiles: Tile[] }[] = [
  { name: 'Before buying', tiles: [
    { id: 'plot-report', label: 'Land record', icon: 'document-text-outline', tone: 'violet', tool: 'plot-lookup', fields: ['state', 'village', 'plot'], missing: 'No plot with that survey number was found in this village. Check the village, district and number on the documents.', help: 'Shows who holds the land, its area and any deeds, loans or cases on the plot.' },
    { id: 'property-history', label: 'Property history', icon: 'time-outline', tone: 'green', tool: 'plot-lookup', fields: ['state', 'village', 'plot'], missing: 'No plot with that survey number was found in this village. Check the village, district and number on the documents.', help: 'Shows past deeds, loans and record changes, so you know how the property changed hands.' },
    // Two searches on its page: eCourts (CourtSearchCard) and, below it, a survey number in the property register.
    { id: 'court-cases', label: 'Court cases', icon: 'briefcase-outline', tone: 'sky', tool: 'village-plots', fields: ['state', 'lgd', 'plot'], need: ['plot'], casesOnly: true, missing: 'No plot with that survey number in this village. Check the number on the documents, or try without the sub-division (123 instead of 123/2A).', help: 'Shows whether a court case is pending on the property or the people involved.' },
    { id: 'city-tax', label: 'City property tax', icon: 'receipt-outline', tone: 'orange', tool: 'tax', fields: ['id', 'state', 'village', 'city'], missing: 'No property with that tax number. Only the towns India Property Register holds are covered: check the number on the latest tax receipt, and add the town.', help: 'Shows the municipal tax record of a property and any dues on it.' },
    { id: 'panchayat-tax', label: 'Panchayat house tax', icon: 'home-outline', tone: 'pink', tool: 'village-houses', fields: ['state', 'lgd'], missing: 'No gram panchayat house register is held for this village.', help: 'Shows the gram panchayat record of village houses and their tax.' },
    { id: 'disputed-land', label: 'Disputed land', icon: 'hammer-outline', tone: 'violet', tool: 'village-cases', fields: ['state', 'lgd'], missing: 'No revenue-court cases are listed for this village.', help: 'Shows revenue-court disputes over land in the village.' },
    { id: 'restricted-land', label: 'Restricted land', icon: 'warning-outline', tone: 'orange', tool: 'village-layers', fields: ['state', 'lgd'], missing: 'No restricted land or planning records are held for this village.', help: 'Shows government, prohibited or acquired land that may not be sold or registered.' },
    { id: 'deeds', label: 'Deeds and mortgages', icon: 'documents-outline', tone: 'sky', tool: 'deed-lookup', fields: ['state', 'office', 'no', 'year'], need: ['office', 'no', 'year'], missing: 'No deed with that number. Check the office, document number and year on the deed. Some offices are not covered yet.', help: 'Shows a registered deed: its date, amount and any loan on the property.' },
    { id: 'land-rates', label: 'Land rates', icon: 'cash-outline', tone: 'green', tool: 'village-rates', fields: ['state', 'lgd'], missing: 'No government land rates are held for this village.', help: 'Shows the government land value, used to work out stamp duty and registration fees.' },
  ] },
  { name: 'Buying', tiles: [
    { id: 'saved', label: 'Saved properties', icon: 'heart-outline', tone: 'pink', href: '/saved', help: 'The properties you saved.' },
    { id: 'map', label: 'Search with map', icon: 'location-outline', tone: 'sky', href: '/map', help: 'Published properties on the map.' },
    { id: 'rera-project', label: 'RERA project', icon: 'ribbon-outline', tone: 'green', tool: 'rera-project', missing: 'No RERA project with that number in this state. Check the number on the RERA certificate.', help: 'A project by its RERA number: status, units and cases against the builder.' },
    { id: 'rera-agent', label: 'RERA agent', icon: 'person-circle-outline', tone: 'orange', tool: 'rera-agents', fields: ['state', 'reg_no'], need: ['reg_no'], missing: 'No agent with that number in this state. Ask the agent for the RERA certificate.', help: 'Whether an agent is registered with RERA.' },
  ] },
];

// A record tool tile by its id, for its own page (app/(tabs)/record/[id].tsx).
// What a new record of a tile costs, shown on its page.
const price = (id: string) => id === 'plot-report' ? '37 coins' : id.startsWith('rera-') ? '5 coins' : recordTile(id) ? '3 coins' : '';
// The hint in an empty box on Seller Studio's Legal search.
const lightHint = () => isDarkTheme() ? '#7F748F' : '#ABA6BA';
const recordTile = (id: string) => tabs.flatMap(x => x.tiles).find((x): x is ToolTile => x.id === id && 'tool' in x);

const tones = () => recordTones(isDarkTheme());

// Seller Studio shows the same two tabs, named for selling.
const sellerTabs = ['Before selling', 'After selling'];

export default function RecordServices() {
  const [tab, setTab] = useState(0), [enabled, setEnabled] = useState(false);
  useEffect(() => { void registerEnabled().then(setEnabled); }, []);
  const { seller } = useRecordsClient();
  // Record tools need the server's government-records key; without it only the app's own screens are shown.
  const tiles = tabs[tab].tiles.filter(x => 'href' in x ? !seller : enabled), look = tones();
  return <View style={s.card}>
    <View style={s.head}><Text accessibilityRole="header" style={s.title}>{t('Property records')}</Text></View>
    <View style={s.tabs}>{tabs.map((x, i) => <Pressable key={x.name} accessibilityRole="tab" accessibilityState={{ selected: tab === i }} onPress={() => setTab(i)} style={[s.tab, tab === i && s.tabOn]}>
      <Text style={[s.tabText, tab === i && s.tabTextOn]}>{t(seller ? sellerTabs[i]! : x.name)}</Text>
    </Pressable>)}</View>
    <View style={s.grid}>{tiles.map(x => <Pressable key={x.id} accessibilityRole="button" accessibilityHint={x.help ? t(x.help) : undefined} onPress={() => { if ('href' in x) router.push(x.href); else if (seller) seller.open(x.id); else router.push({ pathname: '/record/[id]', params: { id: x.id } }); }} style={({ pressed }) => [s.tile, pressed && s.pressed]}>
      <View style={[s.icon, { backgroundColor: look[x.tone].tint }]}><Ionicons name={x.icon} size={26} color={look[x.tone].ink} /></View>
      <Text style={s.tileText}>{t(x.label)}</Text>
    </Pressable>)}</View>
  </View>;
}

// One record tool on its own page: its fields, place choices when a name has several matches, and the answer.
export function RecordTool({ id }: { id: string }) {
  const tile = recordTile(id);
  if (!tile) return <Redirect href="/legal" />;
  return <ToolPage key={tile.id} tile={tile} />;
}

function ToolPage({ tile }: { tile: ToolTile }) {
  const auth = useRecordsClient(), tool = registerTool(tile.tool)!;
  const params = (tile.fields ? tile.fields.map(name => tool.params.find(p => p.name === name)!).filter(Boolean) : tool.params).filter(p => !['page', 'toggle'].includes(p.kind))
    // Buyers are not asked for the town of a tax record; the server looks it up by the number.
    .filter(p => auth.seller || !(tile.id === 'city-tax' && p.name === 'city'));
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(params.filter(p => p.kind === 'state').map(p => [p.name, 'Andhra Pradesh'])));
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [answer, setAnswer] = useState<RegisterToolAnswer | null>(null);
  const [plot, setPlot] = useState<{ busy: boolean; error?: string; answer?: RegisterToolAnswer } | null>(null);
  const full = async (id: string) => {
    if (plot?.busy) return;
    setPlot({ busy: true });
    try { setPlot({ busy: false, answer: await auth.run('plot', { ipr_id: id, view: tile.id }) }); }
    catch (e) { setPlot({ busy: false, error: e instanceof Error ? e.message : t('Could not load this record. Try again later.') }); }
  };
  // Opens one paid section of the property history (deeds, court cases or restricted land) without searching again.
  const unlock = async (section: string) => {
    if (busy) return;
    setBusy(true); setError('');
    try { setAnswer(await auth.run(tool.id, { ...values, view: tile.id, unlock: section })); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  // These pick the village from District, Mandal and Village lists, so typing in another box keeps the village's code.
  const picks = ['plot-report', 'property-history', 'city-tax'].includes(tile.id) ? 'village' : ['court-cases', 'panchayat-tax', 'disputed-land', 'restricted-land'].includes(tile.id) ? 'lgd' : '';
  const set = (name: string, value: string) => { setValues(v => Object.fromEntries(Object.entries({ ...v, [name]: value }).filter(([k]) => !k.endsWith('_code') || (k === `${picks}_code` && name !== 'state')).filter(([k]) => !(picks && name === 'state' && k === picks)))); setAnswer(null); };
  const run = async (extra: Record<string, string> = {}) => {
    if (busy) return;
    Keyboard.dismiss();
    const missing = params.find(p => (p.required || tile.need?.includes(p.name)) && !(values[p.name] || '').trim());
    if (missing) { setError(t('Fill in: {field}', { field: t(missing.label) })); return; }
    const query = { ...values, ...extra };
    // Listed answers (house registers, cases, agents) come in pages: the first page holds the entries.
    const paged: Record<string, string> = tool.params.some(p => p.kind === 'page') ? { page: '1' } : {};
    setBusy(true); setError(''); setAnswer(null); setPlot(null); setValues(query);
    try {
      const next = await auth.run(tool.id, { ...query, ...paged, view: tile.id });
      setAnswer(next);
      // A plot search that names one plot goes straight to its record.
      // The main survey number, offered when the asked one has no record, is not opened by itself.
      const ids = tile.tool === 'village-plots' && !next.choices && !(next.data as { note?: string } | null)?.note ? plotIds(next.data) : [];
      if (ids.length === 1) void full(ids[0]);
    }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  const field = (p: ToolParam) => p.kind === 'state'
    ? <View key={p.name} style={s.field}><FieldLabel icon="map-outline" text={t(p.label)} /><Dropdown compact soft hideLabel title={t(p.label)} searchable options={indianStates.map(name => ({ label: t(name), value: name }))} value={values[p.name] || ''} onChange={v => set(p.name, v)} faint={auth.seller && values[p.name] === 'Andhra Pradesh' ? lightHint() : undefined} /></View>
    : <View key={p.name} style={s.field}><FieldLabel icon={p.name === 'plot' ? 'grid-outline' : 'create-outline'} text={`${t(p.label)}${p.required || tile.need?.includes(p.name) || /optional/i.test(p.label) ? '' : ` (${t('optional')})`}`} />
      <TextInput accessibilityLabel={t(p.label)} value={values[p.name] || ''} onChangeText={v => set(p.name, v)} onSubmitEditing={() => void run()} placeholder={p.example} placeholderTextColor={auth.seller ? lightHint() : colors.muted}
        autoCorrect={false} keyboardType={['number', 'year', 'pincode'].includes(p.kind) ? 'number-pad' : 'default'} returnKeyType="search" style={s.input} /></View>;
  const look = tones()[tile.tone];
  const back = () => (auth.seller ? auth.seller.close() : router.canGoBack() ? router.back() : router.replace('/legal'));
  return <SafeAreaView style={s.screen} edges={['left', 'right']}>
    <View style={[s.pageHead, band(tile.tone)]}>
      <View style={s.bubble} />
      <View style={s.bubbleSmall} />
      <View style={s.heroRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} onPress={back} style={s.close}><Ionicons name="arrow-back" size={20} color="#FFFFFF" /></Pressable>
        <View style={s.heroIcon}><Ionicons name={tile.icon} size={24} color={bands[tile.tone][1]} /></View>
        <Text accessibilityRole="header" style={s.sheetTitle}>{t(tile.label)}</Text>
        {!auth.seller && !!price(tile.id) && <View style={s.coins}><View style={s.coin}><Ionicons name="wallet-outline" size={12} color="#FFFFFF" /></View><Text style={s.coinsText}>{t(price(tile.id))}</Text></View>}
      </View>
    </View>
    {!!tile.help && <Text style={s.heroHelp}>{t(tile.help)}</Text>}
    {/* Scrolls the box being typed in above the keyboard; the gap leaves room for the Look up button too. */}
    <KeyboardAwareScrollView keyboardShouldPersistTaps="handled" bottomOffset={90} contentContainerStyle={s.pageBody}>
      {tile.id === 'court-cases' && <View style={{ marginBottom: 16 }}><CourtSearchCard buttonColor={band(tile.tone)} /></View>}
      <View style={s.page}>
        <View style={s.sectionHead}><View style={[s.sectionIcon, { backgroundColor: look.tint }]}><Ionicons name="create-outline" size={16} color={look.ink} /></View><Text style={s.sectionTitle}>{t('Enter the details')}</Text></View>
        {params.map(p => p.name !== picks ? field(p) : <View key={p.name} style={{ gap: 16 }}>
          {tile.id === 'city-tax' && auth.seller && <Text style={s.small}>{t('Pick a village only for a gram panchayat house. Leave these empty for a town property.')}</Text>}
          {/* The tax lookup takes the village's code as its value; the other lookups take the name with the code beside it. */}
          <PlacePicker key={values.state} state={values.state || ''} onChange={v => { setValues(old => tile.id === 'city-tax' ? { ...old, village: v?.code || '' } : { ...old, [picks]: v?.name || '', [picks + '_code']: v?.code || '' }); setAnswer(null); setError(''); }} />
        </View>)}
        {auth.signedIn
          ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run()} style={[s.button, band(tile.tone), busy && { opacity: 0.6 }]}><Ionicons name="search-outline" size={18} color="white" /><Text style={s.buttonText}>{busy ? t('Checking records…') : t('Look up')}</Text></Pressable>
          : <Pressable accessibilityRole="button" onPress={() => { router.navigate({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }); }} style={[s.button, band(tile.tone)]}><Text style={s.buttonText}>{t('Sign in as a buyer to look up records')}</Text></Pressable>}
        {busy && <ActivityIndicator color={colors.green} />}
        {!!error && !answer?.locked && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      </View>
        {answer?.choices && <View style={s.answer}>
          <Text style={s.resultTitle}>{t(answer.choices.label)}</Text>
          {answer.choices.options.length ? answer.choices.options.map(o => <Pressable key={o.value} accessibilityRole="button" onPress={() => void run({ [answer.choices!.param + '_code']: o.value })} style={s.choice}>
            <Text style={s.choiceText}>{o.label}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>) : <Text style={s.muted}>{t('Nothing matched. Check the spelling, or try the official name from the documents.')}</Text>}
        </View>}
        {/* The full report draws its own cards below, so this one shows for it only when there is something to say. */}
        {answer && !answer.choices && (tile.id !== 'plot-report' || empty(answer.data)) && <View style={s.answer}>
          <View style={s.sectionHead}><View style={[s.sectionIcon, { backgroundColor: look.tint }]}><Ionicons name={empty(answer.data) ? 'file-tray-outline' : 'checkmark-circle-outline'} size={17} color={look.ink} /></View><Text style={s.sectionTitle}>{t('Result')}</Text></View>
          {/* A sub-division often has no record of its own: the main survey number is offered, and opens only when tapped. */}
          {tile.id === 'plot-report' && empty(answer.data) && /\d\s*[/-]/.test(values.plot || '') && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run({ plot: values.plot!.split(/[/-]/)[0]!.trim() })} style={s.more}>
            <Ionicons name="search-outline" size={16} color={colors.green} /><Text style={s.link}>{t('Look up the main survey number {plot}', { plot: values.plot!.split(/[/-]/)[0]!.trim() })}</Text>
          </Pressable>}
          {empty(answer.data) ? <Text style={s.muted}>{t(tile.id === 'city-tax' && !auth.seller ? 'No property with that tax number. Only the towns India Property Register holds are covered: check the number on the latest tax receipt.' : tile.missing || 'No record was found.')}</Text> : tile.id === 'plot-report' ? null : tile.id === 'rera-agent' ? <RecordTable data={answer.data} /> : tile.tool === 'plot-lookup' ? <History data={answer.data} placed={!!(values.district || values.village_code)} locked={answer.locked} busy={busy} error={error} onUnlock={id => void unlock(id)} /> : <Readout value={answer.data} depth={0} onPlot={tile.tool === 'village-plots' && !(plot && !plot.error && plotIds(answer.data).length === 1) ? id => void full(id) : undefined} plotLabel={tile.casesOnly ? 'See court cases' : undefined} />}
            {plot && <View style={s.result}>
              <Text style={s.resultTitle}>{t(tile.casesOnly ? 'Court cases' : 'Full land record')}{tile.casesOnly ? '' : plotNumber(plot.answer?.data)}</Text>
              {plot.busy ? <ActivityIndicator color={colors.green} /> : plot.error ? <Text accessibilityRole="alert" style={s.error}>{plot.error}</Text> : empty(plot.answer?.data) ? <Text style={s.muted}>{t('No record was found.')}</Text> : tile.casesOnly ? <PlotCases data={plot.answer!.data} /> : <PlotReport data={plot.answer!.data as PlotRecord} />}
            </View>}
        </View>}
      {/* The full report has cards of its own, so it sits below the search form rather than inside it. */}
      {tile.id === 'plot-report' && !!answer && !answer.choices && !empty(answer.data) && <View style={s.report}><PlotReport data={answer.data as PlotRecord} /></View>}
    </KeyboardAwareScrollView>
  </SafeAreaView>;
}

// The answers are plain government records of many shapes: shown as labelled lines, lists as small cards.
const hidden = /^(geometry|geojson|polygon|coordinates|bbox|centroid|_|raw|meta|api|slug|ipr_id|source_id|state_lgd|lgd|page|page_size|has_more|answer_part|docs|owner_url|id)$/i;
const heading = (key: string) => { const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim(); return words.charAt(0).toUpperCase() + words.slice(1); };
const empty = (v: unknown): boolean => v == null || v === '' || (Array.isArray(v) && (!v.length || v.every(empty))) || (typeof v === 'object' && !Array.isArray(v) && Object.entries(v as object).every(([k, x]) => hidden.test(k) || empty(x)));
// Links to the record provider's own website are left out: the records are read here in the app.
const registerPage = (key: string, v: unknown) => typeof v === 'string' && (/^https?:\/\/(www\.)?indiapropertyregister\.com/i.test(v) || (/^(url|page|link)$/i.test(key) && v.startsWith('/')));
const plain = (v: unknown) => typeof v === 'boolean' ? (v ? t('Yes') : t('No')) : typeof v === 'number' ? v.toLocaleString('en-IN') : String(v);

// Years and document, plot or PIN numbers are names, not amounts: they are written without commas.
const labelled = (key: string, v: unknown) => /year|(^|_)no$|number$|pin|code/i.test(key) ? String(v) : plain(v);

// The plot ids of a plot search, to open the only one without another tap.
const plotIds = (data: unknown): string[] => {
  const d = data as { matches?: unknown; plots?: unknown } | null, list = Array.isArray(data) ? data : d?.matches ?? d?.plots;
  return Array.isArray(list) ? list.map(x => (x as { ipr_id?: unknown })?.ipr_id).filter((x): x is string => typeof x === 'string') : [];
};

const plotNumber = (data: unknown) => { const n = (data as { plot_no?: unknown } | null | undefined)?.plot_no; return typeof n === 'string' && n ? ` · ${n}` : ''; };

// The history of one plot: where it is, then each kind of record that is listed. It is not an EC.
// `placed`: the buyer gave the district or picked the village, so other villages of the same name need no warning.
function History({ data, placed, locked, busy, error, onUnlock }: { data: unknown; placed: boolean; locked?: { id: string; count: number }[]; busy: boolean; error: string; onUnlock: (id: string) => void }) {
  const record = (data || {}) as Record<string, unknown>;
  const village = (record.resolved_village || {}) as { name?: unknown; tehsil?: unknown; district?: { name?: unknown } };
  const place = [village.name, village.tehsil, village.district?.name].filter(x => typeof x === 'string' && x).join(', ');
  // The third value names the paid section a list belongs to.
  const sections: [string, unknown, string?][] = [['Loans and mortgages', record.charges], ['Land record changes', record.mutations], ['Deeds', record.deeds, 'deeds'], ['Restricted land', record.restricted_land, 'restricted']];
  const paid: Record<string, string> = { deeds: 'Deeds', restricted: 'Restricted land' };
  // Court cases are not shown here: the Court cases tile looks them up by CNR number.
  const offers = (locked || []).filter(x => x.id !== 'cases');
  return <View style={s.lines}>
    {!!place && <Text style={s.resultTitle}>{t('Village checked: {place}', { place })}</Text>}
    {!placed && Array.isArray(record.other_villages) && record.other_villages.length > 0 && <Text style={s.muted}>{t('Other villages share this name. If this is the wrong one, add the district and look up again.')}</Text>}
    <Readout depth={0} value={{ plot_no: record.plot_no, area_sqm: record.area_sqm, land_class: record.land_class }} />
    {sections.filter(([, , id]) => !locked?.some(x => x.id === id)).map(([title, value]) => <HistorySection key={title} title={title} value={value} />)}
    {offers.map(x => <View key={x.id} style={s.group}>
      <Text style={s.groupTitle}>{t(paid[x.id])} ({x.count})</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => onUnlock(x.id)} style={[s.more, busy && { opacity: 0.6 }]}>
        <Ionicons name="lock-closed-outline" size={16} color={colors.green} />
        <Text style={s.link}>{t('View for 3 coins')}</Text>
      </Pressable>
    </View>)}
    {!!offers.length && !!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

// A history entry for a card (RecordCards.tsx), which leaves out the register's internal details. What a buyer must still see goes
// in a note: the entry's own remark, and how it was matched when it is not an exact match for this plot.
function historyCard(entry: Record<string, unknown>): Record<string, unknown> {
  const text = (v: unknown) => typeof v === 'string' ? v.trim() : '', match = text(entry.match);
  const note = [text(entry.note), text(entry.detail), match && match !== 'exact' ? text(entry.match_basis) || heading(match) : ''].filter(Boolean).join('. ');
  return { ...entry, ...(text(entry.kind) ? { kind: restrictionName(text(entry.kind)) } : {}), ...(note ? { note } : {}) };
}

// One kind of record: the first few entries, and a button for the rest, so a busy plot stays readable on a phone.
function HistorySection({ title, value }: { title: string; value: unknown }) {
  const [all, setAll] = useState(false);
  const list = Array.isArray(value) ? value.filter(x => !empty(x)) : null;
  if (empty(value)) return null;
  // Cards show single values only, so an entry with groups or lists inside keeps the full layout.
  const cards = list?.length && list.every(x => typeof x === 'object' && !Array.isArray(x) && Object.entries(x as object).every(([k, v]) => hidden.test(k) || empty(v) || typeof v !== 'object')) ? list as Record<string, unknown>[] : null;
  return <View style={s.group}>
    <Text style={s.groupTitle}>{t(title)}{list?.length ? ` (${list.length})` : ''}</Text>
    {cards ? <RecordCards list={cards.map(historyCard)} /> : <Readout value={list && !all ? list.slice(0, 3) : value} depth={1} />}
    {!cards && !!list && list.length > 3 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: all }} onPress={() => setAll(!all)} style={s.more}>
      <Ionicons name={all ? 'chevron-up' : 'chevron-down'} size={16} color={colors.green} />
      <Text style={s.link}>{all ? t('Show less') : t('Show all {count}', { count: list.length })}</Text>
    </Pressable>}
  </View>;
}

// Only the court cases of a plot record. Case titles are left out, since they name the parties.
function PlotCases({ data }: { data: unknown }) {
  const record = (data || {}) as { court_cases?: unknown; revenue_court_cases?: unknown; court_cases_status?: { checking?: boolean } };
  const cases = [record.court_cases, record.revenue_court_cases].flatMap(x => Array.isArray(x) ? x as Record<string, unknown>[] : []);
  if (!cases.length) return <Text style={s.muted}>{t(record.court_cases_status?.checking ? 'Court cases for this village are still being checked. Try again tomorrow.' : 'No court case is linked to this plot in this service.')}</Text>;
  return <View style={s.lines}><Readout depth={0} value={cases.map(({ court, status, case_no, cnr, filed_on, next_hearing, hearing_on }) => ({ court, status, case_no, cnr, filed_on, next_hearing: next_hearing || hearing_on }))} /><CaseStatusButtons onTap cases={cases} /></View>;
}

// One record as a two-column table: the detail on the left, its value on the right. A place (only a name) is one
// line; any other group inside the record, such as the agent, adds each of its details as its own line.
function tableRows(record: Record<string, unknown>, depth = 0): [string, string][] {
  return Object.entries(record).flatMap(([k, v]): [string, string][] => {
    if (hidden.test(k) || empty(v) || registerPage(k, v) || (typeof v === 'string' && /^https:\/\//.test(v))) return [];
    if (typeof v !== 'object') return [[heading(k), String(labelled(k, v))]];
    if (Array.isArray(v)) return v.every(x => typeof x !== 'object') ? [[heading(k), v.map(plain).join(', ')]] : [];
    const group = v as Record<string, unknown>, shown = Object.keys(group).filter(x => !hidden.test(x) && !empty(group[x]) && !registerPage(x, group[x]));
    if (shown.length === 1 && shown[0] === 'name') return [[heading(k), String(group.name)]];
    return depth < 2 ? tableRows(group, depth + 1) : [];
  });
}

// The icon beside each detail of the table.
const rowIcons: Record<string, Icon> = { State: 'map-outline', District: 'business-outline', Mandal: 'navigate-outline', Locality: 'home-outline', Address: 'location-outline', 'Valid to': 'calendar-outline', 'Approved on': 'checkmark-circle-outline', 'Submitted on': 'paper-plane-outline' };

// A registered agent: who they are and whether the registration is still valid, then the other details as a table.
function RecordTable({ data }: { data: unknown }) {
  const rows = tableRows((data || {}) as Record<string, unknown>), value = (key: string) => rows.find(([k]) => k === key)?.[1] || '';
  const name = value('Name'), number = value('Reg no'), until = value('Valid to'), note = value('Note');
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const valid = /^\d{4}-\d{2}-\d{2}/.test(until) ? until.slice(0, 10) >= today : null, dark = isDarkTheme();
  const rest = rows.filter(([k]) => !['Name', 'Reg no', 'Kind', 'Note'].includes(k));
  return <View style={s.profile}>
    <View style={s.who}>
      <View style={s.avatar}><Text style={s.initial}>{(name || number).trim().slice(0, 1).toUpperCase()}</Text></View>
      <View style={{ flex: 1, gap: 4 }}>
        {!!name && <Text style={s.whoName}>{name}</Text>}
        <Text style={s.whoNumber}>{number}</Text>
        {valid !== null && <View style={[s.badge, { backgroundColor: valid ? (dark ? '#1F3A32' : '#DDF4EA') : colors.dangerSoft }]}>
          <Ionicons name={valid ? 'shield-checkmark' : 'alert-circle'} size={14} color={valid ? colors.emerald : colors.danger} />
          <Text style={[s.badgeText, { color: valid ? colors.emerald : colors.danger }]}>{t(valid ? 'Valid' : 'Expired')}</Text>
        </View>}
      </View>
    </View>
    <View style={s.table}>{rest.map(([key, text], i) => <View key={`${key}${i}`} style={[s.tableRow, i > 0 && s.tableLine]}>
      <View style={s.tableKey}><Ionicons name={rowIcons[key] || 'ellipse-outline'} size={15} color={colors.green} /><Text style={s.tableKeyText}>{key}</Text></View>
      <Text style={s.tableValue}>{text}</Text>
    </View>)}</View>
    {!!note && <Text style={s.small}>{note}</Text>}
  </View>;
}

export function Readout({ value, depth, onPlot, plotLabel }: { value: unknown; depth: number; onPlot?: (id: string) => void; plotLabel?: string }) {
  if (empty(value)) return null;
  if (Array.isArray(value)) {
    const shown = value.filter(x => !empty(x)).slice(0, 25);
    if (shown.every(x => typeof x !== 'object')) return <Text style={s.text}>{shown.map(plain).join(', ')}</Text>;
    return <View style={s.list}>
      {shown.map((x, i) => <View key={i} style={s.entry}><Readout value={x} depth={depth + 1} onPlot={onPlot} plotLabel={plotLabel} /></View>)}
      {value.length > shown.length && <Text style={s.small}>{t('Showing {shown} of {count}.', { shown: shown.length, count: value.length })}</Text>}
    </View>;
  }
  if (typeof value !== 'object') return <Text style={s.text}>{plain(value)}</Text>;
  const record = value as Record<string, unknown>, entries = Object.entries(record).filter(([k, v]) => !hidden.test(k) && !empty(v) && !registerPage(k, v));
  const plotId = onPlot && typeof record.ipr_id === 'string' ? record.ipr_id : '';
  return <View style={s.lines}>{entries.map(([k, v]) => {
    if (typeof v === 'string' && /^https:\/\//.test(v)) return <Pressable key={k} accessibilityRole="link" onPress={() => void Linking.openURL(v)} style={s.lineRow}><Text style={s.link}>{heading(k)}</Text><Ionicons name="open-outline" size={13} color={colors.green} /></Pressable>;
    if (typeof v !== 'object') return <View key={k} style={s.lineRow}><Text style={s.key}>{heading(k)}</Text><Text style={s.value}>{labelled(k, v)}</Text></View>;
    if (depth >= 3) return null;
    return <View key={k} style={s.group}><Text style={s.groupTitle}>{heading(k)}</Text><Readout value={v} depth={depth + 1} onPlot={onPlot} plotLabel={plotLabel} /></View>;
  })}{!!plotId && <Pressable accessibilityRole="button" onPress={() => onPlot!(plotId)} style={s.more}><Ionicons name="document-text-outline" size={16} color={colors.green} /><Text style={s.link}>{t(plotLabel || 'See the full land record: deeds, loans and cases')}</Text></Pressable>}</View>;
}

const s = themed(() => StyleSheet.create({
  card: { gap: 14, backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.line, padding: 18, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, minHeight: 42, borderRadius: 999, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, backgroundColor: colors.surface },
  tabOn: { borderColor: 'transparent', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 8px 18px -10px rgba(101,52,220,0.8)' },
  tabText: { fontSize: 14, fontWeight: '700', color: colors.green },
  tabTextOn: { color: '#FFFFFF' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  tile: { width: '33.33%', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  icon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tileText: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.ink, textAlign: 'center' },
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  pageHead: { gap: 10, width: '92%', maxWidth: 608, alignSelf: 'center', marginTop: 12, padding: 14, borderRadius: 26, overflow: 'hidden', boxShadow: '0 18px 34px -18px rgba(40,20,90,0.6)' },
  bubble: { position: 'absolute', right: -34, top: -54, width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.13)' },
  pageBody: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, paddingBottom: 40 },
  page: { gap: 16, backgroundColor: colors.surface, borderRadius: 28, borderWidth: 1, borderColor: colors.line, padding: 18, boxShadow: '0 14px 34px -20px rgba(101,52,220,0.45)' },
  bubbleSmall: { position: 'absolute', right: 70, bottom: -38, width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,255,255,0.09)' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  heroHelp: { width: '92%', maxWidth: 608, alignSelf: 'center', marginTop: 10, paddingHorizontal: 6, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'left' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.line },
  sectionIcon: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.ink },
  answer: { gap: 12, marginTop: 16, backgroundColor: colors.surface, borderRadius: 28, borderWidth: 1, borderColor: colors.line, padding: 18, boxShadow: '0 14px 34px -20px rgba(101,52,220,0.45)' },
  sheetTitle: { flex: 1, fontSize: 20, lineHeight: 26, fontWeight: '800', color: '#FFFFFF' },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  field: { gap: 6 },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingVertical: 5, paddingLeft: 5, paddingRight: 11, borderRadius: 999, backgroundColor: '#FFFFFF' },
  coinsText: { fontSize: 12, fontWeight: '800', color: '#7A4A0B' },
  coin: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E39A2D' },
  input: { minHeight: 50, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.soft, paddingHorizontal: 18, fontSize: 16, fontWeight: '600', color: colors.ink },
  button: { flexDirection: 'row', gap: 8, minHeight: 56, marginTop: 6, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, boxShadow: '0 14px 24px -14px rgba(40,20,90,0.7)' },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  error: { fontSize: 14, color: colors.danger },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
  report: { width: '100%', maxWidth: 960, alignSelf: 'center', marginTop: 16 },
  result: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  resultTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.soft },
  choiceText: { flex: 1, fontSize: 15, color: colors.ink },
  list: { gap: 8 },
  profile: { gap: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, backgroundColor: colors.soft, backgroundImage: gradients.soft },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: colors.fill, backgroundImage: gradients.primary },
  initial: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  whoName: { fontSize: 16, lineHeight: 21, fontWeight: '800', color: colors.ink },
  whoNumber: { fontSize: 12, fontWeight: '700', color: colors.muted },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '800' },
  table: { borderRadius: 20, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  tableRow: { flexDirection: 'row', alignItems: 'stretch' },
  tableLine: { borderTopWidth: 1, borderColor: colors.line },
  tableKey: { width: '42%', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 12, backgroundColor: colors.sage },
  tableKeyText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.muted },
  tableValue: { flex: 1, paddingHorizontal: 12, paddingVertical: 11, fontSize: 13, fontWeight: '700', color: colors.ink },
  entry: { borderRadius: 18, borderWidth: 1, borderLeftWidth: 4, borderColor: colors.line, borderLeftColor: colors.green, backgroundColor: colors.sage, padding: 14 },
  lines: { gap: 6 },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 2 },
  key: { width: '40%', fontSize: 13, lineHeight: 18, color: colors.muted },
  value: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  group: { gap: 6, marginTop: 4 },
  groupTitle: { fontSize: 13, fontWeight: '800', color: colors.green },
  text: { fontSize: 13, lineHeight: 18, color: colors.ink },
  link: { color: colors.green, fontWeight: '700', fontSize: 13 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 4, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.soft },
}));
