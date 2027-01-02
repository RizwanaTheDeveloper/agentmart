// Research -> Plot references (seller/app/research.tsx): find a CRDA plot, import a file, and the saved references.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Directory, File } from 'expo-file-system';
import { canWrite } from '../../../../shared/seller-lib/access';
import type { WorkspaceData } from '../../../../shared/seller-lib/model';
import { translateText } from '../../../../shared/seller-lib/seller-i18n';
import Select, { inputColors } from './Select';
import { useKept } from '../lib/kept';
import { font, palettes } from '../lib/theme';
import { sellerFetch, type Perform } from '../hooks/useSellerWorkspace';

type Props = { data: WorkspaceData; origin: string; account: string; theme: 'light' | 'dark'; language: string; perform: Perform; onStartListing: () => void };
type Reference = { code: string; village?: string; area?: number; [key: string]: unknown };
const HEADER = 'plot_code,village,rs_no,extn_sqyrd,latitude,longitude\n';

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (c === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); if (row.some(x => x.trim())) rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw Error('CSV has an unclosed quoted field.');
  row.push(cell);
  if (row.some(x => x.trim())) rows.push(row);
  const keys = rows.shift()?.map(k => k.trim().replace(/^\uFEFF/, '')) || [];
  return rows.map(r => Object.fromEntries(keys.map((k, i) => [k, r[i]?.trim() || ''])));
}

function readReferences(name: string, text: string): Reference[] {
  let rows: any[];
  if (name.toLowerCase().endsWith('.csv')) rows = parseCsv(text);
  else {
    const value = JSON.parse(text);
    rows = Array.isArray(value) ? value : value.features || value.records;
    if (!Array.isArray(rows)) throw Error('Use a JSON array, GeoJSON or ArcGIS export.');
  }
  const safe = rows.slice(0, 100).map(row => {
    const p = row.properties || row.attributes || row, point = row.geometry?.type === 'Point' ? row.geometry.coordinates : null;
    return { code: String(p.plot_code || p.code || '').trim(), village: p.village || '', district: p.district || '', mandal: p.mandal || '', survey: p.rs_no || p.survey || '', area: Number(p.extn_sqyrd || p.area || 0), lat: p.latitude || p.lat || point?.[1] || null, lon: p.longitude || p.lon || point?.[0] || null, source: 'User import · ' + name };
  }).filter(x => x.code);
  if (!safe.length) throw Error('No plot_code or code column found.');
  return safe;
}

export default function PlotReferences({ data, origin, account, theme, language, perform, onStartListing }: Props) {
  const c = palettes[theme], field = inputColors[theme];
  const t = (text: string) => translateText(text, language) ?? text;
  const userId = String(data.user.userId || '');
  const [mode, setMode] = useKept(`${userId}:plot-mode`, 'code');
  const [q, setQ] = useKept(`${userId}:plot-q`, '');
  const [results, setResults] = useKept<Reference[]>(`${userId}:plot-results`, []);
  const [querying, setQuerying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState('');
  const saved = (data.records || []).filter(r => r.kind === 'reference') as any[];
  const write = canWrite(data.user.role || '');

  async function search() {
    if (!q.trim() || querying) return;
    setQuerying(true); setError(''); setNotice('');
    try {
      const reply = await sellerFetch(origin, account, '/api/research?' + new URLSearchParams({ q: q.trim(), mode }));
      const body = await reply.json() as { features?: Reference[]; error?: string };
      if (!reply.ok) throw Error(body.error);
      setResults(body.features || []);
      if (!body.features?.length) setError('No matching plot references. Try an exact plot code or import a file.');
    } catch (e) { setError((e as Error).message); }
    finally { setQuerying(false); }
  }
  async function importFile() {
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ['text/csv', 'text/comma-separated-values', 'application/json', 'application/geo+json', 'application/octet-stream'] });
      if (picked.canceled) return;
      const file = picked.result;
      if ((file.size || 0) > 2000000) throw Error('Import files must be below 2 MB.');
      const found = readReferences(file.name, await file.text());
      setResults(found); setError(''); setNotice(found.length + ' references ready to review. Unknown fields were discarded.');
    } catch (e) { setError((e as Error).message || 'Could not open the file.'); }
  }
  async function template() {
    try {
      const folder = await Directory.pickDirectoryAsync();
      folder.createFile('plot-reference-template.csv', 'text/csv').write(HEADER);
      setError(''); setNotice('CSV template saved.');
    } catch (e) { if (!/cancel/i.test((e as Error).message || '')) setError('Could not save the template here. Choose another folder.'); }
  }
  async function keep(reference: Reference) {
    setSaving(reference.code); setError('');
    try { await perform('save', { kind: 'reference', data: reference }); setNotice('Plot reference saved'); }
    catch (e) { setError((e as Error).message); }
    finally { setSaving(''); }
  }

  const card = [s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }];
  const ink = { color: c.ink }, muted = [s.muted, { color: c.muted }];
  const button = (label: string, icon: React.ComponentProps<typeof Feather>['name'], onPress: () => void, disabled = false, quiet = false) =>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[s.button, quiet ? { backgroundColor: theme === 'dark' ? '#37264B' : '#EFE7FB' } : { backgroundImage: c.fill, backgroundColor: c.violet }, disabled && { opacity: 0.55 }]}>
      <Feather name={icon} size={16} color={quiet ? c.violet : '#FFFFFF'} /><Text style={[s.buttonText, { color: quiet ? c.violet : '#FFFFFF' }]}>{t(label)}</Text>
    </Pressable>;

  return <>
    <View style={card}>
      <View style={s.h2Row}><Ionicons name="location-outline" size={21} color={c.ink} /><Text accessibilityRole="header" style={[s.h2, ink]}>{t('Find a CRDA plot')}</Text><Text style={[s.badge, { color: c.muted, borderColor: c.line }]}>{t('Official GIS')}</Text></View>
      <Text style={muted}>{t('Search APCRDA GIS by plot code or village. Availability depends on the upstream service.')}</Text>
      <Select label={t('Search by')} value={mode} options={[{ value: 'code', label: t('Exact plot code') }, { value: 'village', label: t('Village') }]} onChange={setMode} theme={theme} />
      <View style={s.field}>
        <Text style={[s.label, { color: field.field }]}>{t('Plot code or village')} *</Text>
        <TextInput accessibilityLabel={t('Plot code or village')} value={q} onChangeText={setQ} onSubmitEditing={() => void search()} placeholder="e.g. Thullur" placeholderTextColor={c.muted} maxLength={100}
          style={[s.input, { color: c.ink, backgroundColor: field.input, borderColor: field.line }]} />
      </View>
      {querying ? <ActivityIndicator color={c.violet} /> : button('Search official GIS', 'search', () => void search(), !q.trim())}
    </View>

    <View style={card}>
      <View style={s.h2Row}><Feather name="upload" size={21} color={c.ink} /><Text accessibilityRole="header" style={[s.h2, ink]}>{t('Import plot references')}</Text></View>
      <Pressable accessibilityRole="button" onPress={() => void importFile()} style={[s.upload, { borderColor: theme === 'dark' ? '#46364F' : '#BAC5D1', backgroundColor: theme === 'dark' ? '#2A202F' : '#F2F8F7' }]}>
        <Feather name="upload" size={24} color={c.muted} /><Text style={[s.uploadTitle, ink]}>{t('Choose a reference file')}</Text><Text style={[s.small, { color: c.muted }]}>CSV / JSON / GeoJSON · {t('below 2 MB')}</Text>
      </Pressable>
      {button('Download CSV template', 'download', () => void template())}
    </View>

    {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
    {!!notice && <Text style={[s.notice, { color: c.violet }]}>{t(notice)}</Text>}

    {results.length > 0 && <View style={card}>
      <Text accessibilityRole="header" style={[s.h2, ink]}>{t('Review imported references')}</Text>
      <Text style={muted}>{results.length} {t('plots')}</Text>
      {results.map((r, i) => {
        const known = saved.some(item => item.code === r.code);
        return <View key={i} style={[s.row, { borderColor: c.line }]}>
          <View style={s.rowCopy}><Text style={[s.rowTitle, ink]}>{r.code}</Text><Text style={[s.small, { color: c.muted }]}>{r.village || t('Not supplied')} · {r.area || t('Not supplied')} sq yd</Text></View>
          {button(known ? 'Saved' : 'Save reference', 'bookmark', () => void keep(r), !write || known || !!saving, true)}
        </View>;
      })}
    </View>}

    <Text accessibilityRole="header" style={[s.h2, s.desk, ink]}>{t('Your reference desk')}</Text>
    <Text style={muted}>{t('Reference data does not establish ownership or sale availability.')}</Text>
    {saved.map(r => <View key={r.id} style={card}>
      <Text style={[s.badge, s.start, { color: c.muted, borderColor: c.line }]}>{t('Plot reference')}</Text>
      <Text style={[s.code, ink]}>{r.code}</Text>
      <Text style={muted}>{r.village || t('Village not supplied')} · {r.area || '—'} sq yd</Text>
      <Text style={[s.small, { color: c.muted }]}>{r.source} · {new Date(r.importedAt || r.created).toLocaleDateString('en-IN')}</Text>
      {write && button('Start a listing', 'plus', onStartListing, false, true)}
    </View>)}
    {!saved.length && <View style={[card, s.empty]}>
      <Ionicons name="business-outline" size={30} color={c.violet} />
      <Text style={[s.code, ink]}>{t('Build your plot reference desk')}</Text>
      <Text style={[muted, { textAlign: 'center' }]}>{t('Find a plot or import a file, then review and save the relevant records.')}</Text>
    </View>}
  </>;
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 26, padding: 14, marginBottom: 16, gap: 10 },
  h2Row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h2: { fontFamily: font, fontSize: 17.92, fontWeight: '700', flexShrink: 1 },
  desk: { marginTop: 4 },
  badge: { fontFamily: font, fontSize: 11, fontWeight: '600', borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8, marginLeft: 'auto' },
  start: { alignSelf: 'flex-start', marginLeft: 0 },
  muted: { fontFamily: font, fontSize: 14, lineHeight: 23 },
  small: { fontFamily: font, fontSize: 12, lineHeight: 19 },
  field: { gap: 6 },
  label: { fontFamily: font, fontSize: 14, fontWeight: '500' },
  input: { fontFamily: font, fontSize: 16, minHeight: 44, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10 },
  button: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 13 },
  buttonText: { fontFamily: font, fontSize: 13, fontWeight: '600' },
  upload: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 9, paddingVertical: 25, paddingHorizontal: 18, alignItems: 'center', gap: 9, marginVertical: 8 },
  uploadTitle: { fontFamily: font, fontSize: 14, fontWeight: '500' },
  error: { fontFamily: font, fontSize: 14, color: '#A8694C', backgroundColor: '#FFF1EB', borderColor: '#F3DACA', borderWidth: 1, borderRadius: 8, paddingVertical: 14, paddingHorizontal: 17, marginBottom: 12 },
  notice: { fontFamily: font, fontSize: 14, fontWeight: '600', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1 },
  rowCopy: { flex: 1 },
  rowTitle: { fontFamily: font, fontSize: 14, fontWeight: '700' },
  code: { fontFamily: font, fontSize: 16, fontWeight: '700' },
  empty: { alignItems: 'center', paddingVertical: 28 },
});
