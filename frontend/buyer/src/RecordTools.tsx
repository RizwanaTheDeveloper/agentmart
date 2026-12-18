// Every India Property Register tool (shared/register-tools.ts), on the Legal tab. The server checks each value, finds place codes
// from names, keeps paid answers and removes people's names; this card draws whatever comes back as fields, rows and outlines.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Switch, TextInput, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { registerTool, registerTools, type RegisterTool, type ToolParam } from '../../shared/register-tools';
import { viewBlocks, viewMapPaths, viewNextPart, type ViewBlock, type ViewCell } from '../../shared/register-view';
import { indianStates } from '../../shared/states';
import { AppText as Text } from './AppText';
import Dropdown from './Dropdown';
import { t } from './i18n';
import { registerToolRun, type RegisterToolAnswer } from './register';
import { colors, themed } from './theme';

const disclaimer = 'Records come from India Property Register, an independent service, as last read from government sources. They are not proof of title or certified copies. Names of people are not shown.';
const numeric: ToolParam['kind'][] = ['number', 'year', 'page', 'pincode', 'lat', 'lon'];
// Wallet tools are for Seller Studio owners and managers only.
const buyerTools = registerTools.filter(x => !x.seller);

function Cell({ value, onPlot }: { value: ViewCell; onPlot: (id: string) => void }) {
  if (value.url) return <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(value.url!)}><Text style={st.link}>{t(value.text)}</Text></Pressable>;
  if (value.plot) return <Pressable accessibilityRole="button" accessibilityHint={t('Opens the plot record')} onPress={() => onPlot(value.plot!)}><Text style={st.link}>{value.text}</Text></Pressable>;
  return <Text style={st.value}>{value.text === 'Yes' || value.text === 'No' ? t(value.text) : value.text}</Text>;
}

function MapBlock({ block }: { block: Extract<ViewBlock, { kind: 'map' }> }) {
  const width = Math.min(useWindowDimensions().width - 72, 560), height = Math.round(width * 0.62);
  const { paths, dots } = viewMapPaths(block, width, height);
  return <View style={{ gap: 4 }}>
    <Svg width={width} height={height} accessibilityLabel={t('Map of the record')} style={st.map}>
      {paths.map((d, i) => <Path key={i} d={d} fill="rgba(101,52,220,0.12)" stroke={colors.green} strokeWidth={1} />)}
      {dots.map(([x, y], i) => <Circle key={`p${i}`} cx={x} cy={y} r={4} fill="#C923C3" />)}
    </Svg>
    <Text style={st.small}>{t('{count} outlines drawn from the record', { count: block.count })}</Text>
  </View>;
}

export function Blocks({ blocks, onPlot }: { blocks: ViewBlock[]; onPlot: (id: string) => void }) {
  return <>{blocks.map((b, i) => {
    if (b.kind === 'map') return <MapBlock key={i} block={b} />;
    if (b.kind === 'fields') return <View key={i} style={st.section}>
      <Text accessibilityRole="header" style={st.sectionTitle}>{b.title}</Text>
      {b.rows.map((r, j) => <View key={j} style={st.pair}><Text style={st.label}>{r.label}</Text><Cell value={r.value} onPlot={onPlot} /></View>)}
    </View>;
    // A table becomes one small card per row on a phone.
    return <View key={i} style={st.section}>
      <Text accessibilityRole="header" style={st.sectionTitle}>{b.title} ({b.rows.length + b.more})</Text>
      {b.rows.slice(0, 100).map((r, j) => <View key={j} style={st.rowCard}>{r.map((c, k) => c.text ? <View key={k} style={st.pair}><Text style={st.label}>{b.columns[k]}</Text><Cell value={c} onPlot={onPlot} /></View> : null)}</View>)}
      {b.rows.length + b.more > 100 && <Text style={st.small}>{t('{count} more not shown. Narrow the search or use the next page.', { count: b.rows.length + b.more - 100 })}</Text>}
    </View>;
  })}</>;
}

export default function RecordTools({ token }: { token?: string }) {
  const [toolId, setToolId] = useState('rera-projects'), [values, setValues] = useState<Record<string, string>>({ state: 'Andhra Pradesh' });
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [answer, setAnswer] = useState<RegisterToolAnswer | null>(null), [asked, setAsked] = useState<Record<string, string>>({});
  const tool = registerTool(toolId) as RegisterTool;
  const set = (name: string, value: string) => setValues(v => ({ ...v, [name]: value }));

  const run = async (id: string, query: Record<string, string>) => {
    if (!token || busy) return;
    const chosen = registerTool(id)!;
    const missing = chosen.params.find(p => p.required && p.kind !== 'state' && !(query[p.name] || query[p.name + '_code'] || '').trim());
    if (missing) { setError(t('Fill in: {field}', { field: t(missing.label) })); return; }
    setBusy(true); setError(''); setAnswer(null); setAsked(query);
    try { setAnswer(await registerToolRun(id, query, token)); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  const submit = () => { const q: Record<string, string> = {}; for (const p of tool.params) if (values[p.name]) q[p.name] = values[p.name]; if (tool.params.some(p => p.kind === 'state' && p.required) && !q.state) q.state = 'Andhra Pradesh'; void run(toolId, q); };
  const choose = (id: string) => { setToolId(id); setAnswer(null); setError(''); };
  const openPlot = (id: string) => { choose('plot'); set('ipr_id', id); void run('plot', { ipr_id: id }); };
  const page = Number(asked.page || 1), hasPage = tool.params.some(p => p.kind === 'page');
  const part = answer?.data !== undefined && answer.data !== null ? viewNextPart(answer.data) : undefined;
  const blocks = answer?.data !== undefined && answer.data !== null ? viewBlocks(answer.data, t(tool.label)) : [];

  return <View style={st.card}>
    <Text accessibilityRole="header" style={st.title}>{t('All government records')}</Text>
    <Text style={st.muted}>{t('Places, plots, rates, plans, city property, RERA, deeds, court cases, auctions and allotments.')}</Text>
    <Dropdown title={t('What to look up')} searchable options={buyerTools.map(x => ({ label: `${t(x.group)} · ${t(x.label)}`, value: x.id }))} value={toolId} onChange={choose} />
    <Text style={st.muted}>{t(tool.help)}</Text>
    {tool.params.map(p => {
      if (p.kind === 'toggle') return <View key={toolId + p.name} style={st.toggle}><Text style={[st.value, { flex: 1 }]}>{t(p.label)}</Text>
        <Switch accessibilityLabel={t(p.label)} value={values[p.name] === '1'} onValueChange={on => set(p.name, on ? '1' : '')} trackColor={{ true: colors.green }} /></View>;
      if (p.kind === 'state') return <Dropdown key={toolId + p.name} compact title={t(p.label)} searchable
        options={[...(p.required ? [] : [{ label: t('All states'), value: '' }]), ...indianStates.map(name => ({ label: t(name), value: name }))]}
        value={values.state ?? (p.required ? 'Andhra Pradesh' : '')} onChange={next => set('state', next)} />;
      if (p.kind === 'select') return <Dropdown key={toolId + p.name} compact title={t(p.label)} options={[{ label: t('Choose'), value: '' }, ...p.options!.map(o => ({ label: o, value: o }))]} value={values[p.name] || ''} onChange={next => set(p.name, next)} />;
      return <View key={toolId + p.name} style={st.field}>
        <Text style={st.label}>{t(p.label)}{p.required ? ' *' : ''}</Text>
        <TextInput accessibilityLabel={t(p.label)} value={values[p.name] || ''} onChangeText={v => set(p.name, v)} onSubmitEditing={submit} placeholder={p.example} placeholderTextColor={colors.muted}
          autoCorrect={false} autoCapitalize="none" keyboardType={numeric.includes(p.kind) ? 'decimal-pad' : 'default'} maxLength={p.name === 'q' ? 300 : 120} returnKeyType="search" style={st.input} />
      </View>;
    })}
    {token
      ? <Pressable accessibilityRole="button" disabled={busy} onPress={submit} style={[st.button, busy && { opacity: 0.6 }]}><Ionicons name="search-outline" size={18} color="white" /><Text style={st.buttonText}>{busy ? t('Looking up…') : t('Look up')}</Text></Pressable>
      : <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } })} style={st.button}><Text style={st.buttonText}>{t('Sign in as a buyer to check a plot')}</Text></Pressable>}
    {busy && <ActivityIndicator color={colors.green} />}
    {!!error && <Text accessibilityRole="alert" style={st.error}>{error}</Text>}
    {answer?.choices && <View style={st.section}>
      <Text style={st.sectionTitle}>{answer.choices.options.length ? t('Choose the place') : t('Place not found')}</Text>
      {!answer.choices.options.length && <Text style={st.muted}>{t('Check the spelling, or use the official name in English.')}</Text>}
      {answer.choices.options.map(o => <Pressable key={o.value} accessibilityRole="button" onPress={() => void run(toolId, { ...asked, [answer.choices!.param + '_code']: o.value })} style={st.choice}>
        <Text style={[st.value, { flex: 1 }]}>{o.label}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></Pressable>)}
    </View>}
    {answer && !answer.choices && <>
      {answer.data === null || answer.data === undefined ? <Text style={st.value}>{t('No record was found.')}</Text> : <Blocks blocks={blocks} onPlot={openPlot} />}
      {(hasPage || !!part) && <View style={st.chips}>
        {hasPage && page > 1 && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(toolId, { ...asked, page: String(page - 1) })} style={st.chip}><Text style={st.value}>{t('Previous page')}</Text></Pressable>}
        {hasPage && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(toolId, { ...asked, page: String(page + 1) })} style={st.chip}><Text style={st.value}>{t('Next page')}</Text></Pressable>}
        {!!part && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(toolId, { ...asked, part: String(part) })} style={st.chip}><Text style={st.value}>{t('Load the rest')}</Text></Pressable>}
      </View>}
      <Text style={st.small}>{t(disclaimer)}</Text>
      <Text style={st.small}>{answer.source}{answer.fetchedAt ? ` · ${answer.fetchedAt.slice(0, 10)}` : ''}</Text>
    </>}
  </View>;
}

const st = themed(() => StyleSheet.create({
  card: { gap: 12, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  field: { gap: 4 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted },
  value: { fontSize: 14, lineHeight: 20, color: colors.ink },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  button: { flexDirection: 'row', gap: 8, minHeight: 48, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 15 },
  error: { fontSize: 14, color: '#B42318' },
  section: { gap: 6, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  pair: { gap: 1 },
  rowCard: { gap: 6, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderTopWidth: 1, borderColor: colors.line },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16 },
  link: { color: colors.green, fontWeight: '700', fontSize: 14 },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
  map: { borderRadius: 12, backgroundColor: colors.soft },
}));
