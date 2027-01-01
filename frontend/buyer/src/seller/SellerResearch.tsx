// Seller research in the native app: CRDA plot lookup and import, saved plot references, legal portals and investment scenarios.
// Saving a reference writes to the seller workspace through the account token. Nothing is sent to other services from here.
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { AppText as Text } from '../AppText';
import { authClient } from '../auth/client';
import { CalculatorScreen } from '../calculators/CalculatorScreen';
import { Actions, Field, Results } from '../calculators/ui';
import { Button, Pills } from './studio/common';
import { colors } from '../theme';
import { calculateScenarios } from '../../../shared/investment';
import { formatInr } from '../../../shared/calculators-math';
import { parseCsv } from '../../../shared/csv';
import { sellerApi } from '../api';
import { LegalChecks } from './SellerLegalCheck';

type Found = { code: string; village: string; district: string; mandal: string; survey: string; area: number; lat: number | null; lon: number | null; source: string };
type Saved = Found & { id: string; kind: string; created?: string; importedAt?: string };
type Tab = 'plots' | 'legal' | 'investment';

const portals: [string, string][] = [
  ['CRDA plot lookup', 'https://crda.ap.gov.in/apcrdav2/Views/KnowYourPlot.aspx'],
  ['AP encumbrance search', 'https://registration.ec.ap.gov.in/ecSearch'],
  ['MeeBhoomi revenue records', 'https://meebhoomi.ap.gov.in/'],
  ['AP registration services', 'https://registration.ap.gov.in/'],
  ['AP RERA project search', 'https://rera.ap.gov.in/RERA/Views/index.html'],
];
const scenarioFields = [
  { key: 'price', label: 'Purchase price (INR)' }, { key: 'acquisition', label: 'Acquisition costs (%)' },
  { key: 'holding', label: 'Annual holding cost (INR)' }, { key: 'selling', label: 'Sale costs (%)' },
  { key: 'inflation', label: 'Inflation assumption (%)' }, { key: 'rate0', label: 'Downside rate (%)' },
  { key: 'rate1', label: 'Moderate rate (%)' }, { key: 'rate2', label: 'Higher-growth rate (%)' },
  { key: 'monthlyRent', label: 'Monthly rental income (INR)' }, { key: 'years', label: 'Years' },
] as const;
const defaults: Record<string, string> = { price: '5000000', acquisition: '0', holding: '0', selling: '0', inflation: '0', rate0: '-2', rate1: '5', rate2: '8', monthlyRent: '0', years: '10' };
const message = (error: unknown) => (error as Error).message || 'Something went wrong. Please try again.';

// Rows from a JSON file: a plain array, a GeoJSON collection, or an export with "records".
function jsonRows(text: string): Record<string, unknown>[] {
  const value = JSON.parse(text);
  const rows = Array.isArray(value) ? value : value.features || value.records;
  if (!Array.isArray(rows)) throw Error('Use a JSON array, GeoJSON or ArcGIS export.');
  return rows;
}

export default function SellerResearch() {
  const [tab, setTab] = useState<Tab>('plots');
  const [token, setToken] = useState('');
  const [role, setRole] = useState('');
  const [saved, setSaved] = useState<Saved[]>([]);
  const [mode, setMode] = useState<'code' | 'village'>('code');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Found[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [values, setValues] = useState<Record<string, string>>(defaults);

  useEffect(() => { void authClient.freshToken().then(value => setToken(value || '')).catch(() => setToken('')); }, []);

  const loadSaved = useCallback(async () => {
    if (!token) return;
    try {
      const data = await sellerApi<{ user: { role: string }; records: Saved[] }>('workspace', { token });
      setRole(data.user.role);
      setSaved(data.records.filter(record => record.kind === 'reference'));
    } catch (cause) { setError(message(cause)); }
  }, [token]);
  useEffect(() => { void Promise.resolve().then(loadSaved); }, [loadSaved]);

  const canSave = role !== '' && role !== 'viewer';

  async function search() {
    const q = query.trim();
    if (!q) { setError('Enter a plot code or village.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const data = await sellerApi<{ features: Found[] }>(`research?${new URLSearchParams({ q, mode })}`, { token });
      setResults(data.features);
      if (!data.features.length) setError('No matching plot references. Try an exact plot code or import a file.');
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function importFile() {
    const picked = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'application/json', 'application/geo+json', 'text/plain'], copyToCacheDirectory: true }).catch(() => null);
    const asset = picked && !picked.canceled ? picked.assets[0] : null;
    if (!asset) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if ((asset.size ?? 0) > 2_000_000) throw Error('Import files must be below 2 MB.');
      const text = await new File(asset.uri).text();
      const rows = asset.name.toLowerCase().endsWith('.csv') ? parseCsv(text) : jsonRows(text);
      const found = rows.slice(0, 100).map(row => {
        const p = ((row.properties || row.attributes || row) as Record<string, any>);
        const point = (row.geometry as { type?: string; coordinates?: number[] } | undefined)?.type === 'Point' ? (row.geometry as { coordinates: number[] }).coordinates : null;
        return { code: String(p.plot_code || p.code || '').trim(), village: p.village || '', district: p.district || '', mandal: p.mandal || '', survey: p.rs_no || p.survey || '', area: Number(p.extn_sqyrd || p.area || 0), lat: p.latitude || p.lat || point?.[1] || null, lon: p.longitude || p.lon || point?.[0] || null, source: 'User import · ' + asset.name };
      }).filter(item => item.code);
      if (!found.length) throw Error('No plot_code or code column found.');
      setResults(found);
      setNotice(`${found.length} references ready to review. Unknown fields were discarded.`);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  async function save(found: Found) {
    setError(''); setNotice('');
    try {
      await sellerApi('workspace', { token, body: { action: 'save', kind: 'reference', data: found } });
      setNotice('Plot reference saved');
      await loadSaved();
    } catch (cause) { setError(message(cause)); }
  }

  // Investment scenarios: the same checks and arithmetic as the web app (shared/investment.ts).
  let scenarioError = '';
  let scenarios: ReturnType<typeof calculateScenarios> = [];
  try {
    if (scenarioFields.some(field => values[field.key].trim() === '')) throw Error('Complete every assumption.');
    scenarios = calculateScenarios({ price: Number(values.price), acquisition: Number(values.acquisition), holding: Number(values.holding), selling: Number(values.selling), inflation: Number(values.inflation), years: Number(values.years), monthlyRent: Number(values.monthlyRent), rates: [Number(values.rate0), Number(values.rate1), Number(values.rate2)] });
  } catch (cause) { scenarioError = (cause as Error).message; }

  return <CalculatorScreen>
    <Text style={{ color: colors.green, fontSize: 28, fontWeight: '800' }}>A little research.</Text>
    <Pills label="Research sections" value={tab} onChange={setTab} options={[{ value: 'plots', label: 'Plot references' }, { value: 'legal', label: 'Legal search' }, { value: 'investment', label: 'Investment scenarios' }]} />

    {tab === 'plots' && <>
      <Text style={{ color: colors.ink, fontSize: 18 }}>Find a CRDA plot</Text>
      <Text style={{ color: colors.muted, fontSize: 14 }}>Search APCRDA GIS by plot code or village. Availability depends on the upstream service.</Text>
      <Pills label="Search by" value={mode} onChange={setMode} options={[{ value: 'code', label: 'Exact plot code' }, { value: 'village', label: 'Village' }]} />
      <Field label={mode === 'code' ? 'Plot code' : 'Village'} value={query} onChangeText={setQuery} keyboardType="default" />
      <Button label={busy ? 'Working…' : 'Search official GIS'} onPress={() => void search()} disabled={busy || !token} />
      <Button label="Import plot references (CSV, JSON or GeoJSON)" variant="ghost" onPress={() => void importFile()} disabled={busy || !token} />

      {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
      {!!notice && <Text accessibilityRole="status" style={{ color: colors.emerald }}>{notice}</Text>}

      {results.length > 0 && <>
        <Text style={{ color: colors.ink, fontSize: 18 }}>Review references ({results.length})</Text>
        {results.map((found, index) => {
          const already = saved.some(item => item.code === found.code);
          return <View key={`${found.code}-${index}`} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14, gap: 6, backgroundColor: colors.surface }}>
            <Text style={{ color: colors.ink, fontSize: 16 }}>{found.code}</Text>
            <Text style={{ color: colors.muted, fontSize: 14 }}>{found.village || 'Village not supplied'} · {found.area || 'Area not supplied'} sq yd</Text>
            {canSave && <Pressable accessibilityRole="button" disabled={already || busy} onPress={() => void save(found)} style={{ alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.green, opacity: already ? 0.5 : 1 }}>
              <Text style={{ color: colors.green }}>{already ? 'Saved' : 'Save reference'}</Text>
            </Pressable>}
          </View>;
        })}
      </>}

      <Text style={{ color: colors.ink, fontSize: 18 }}>Your reference desk</Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>Reference data does not establish ownership or sale availability.</Text>
      {saved.length === 0 && <Text style={{ color: colors.muted, fontSize: 14 }}>Find a plot or import a file, then review and save the relevant records.</Text>}
      {saved.map(item => <View key={item.id} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14, gap: 4, backgroundColor: colors.surface }}>
        <Text style={{ color: colors.ink, fontSize: 16 }}>{item.code}</Text>
        <Text style={{ color: colors.muted, fontSize: 14 }}>{item.village || 'Village not supplied'} · {item.area || '—'} sq yd</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{item.source}</Text>
      </View>)}
    </>}

    {tab === 'legal' && <>
      <LegalChecks />
      <Text style={{ color: colors.ink, fontSize: 18 }}>Official sources</Text>
      <Text style={{ color: colors.muted, fontSize: 14 }}>Open the official source for each check.</Text>
      {portals.map(([title, url]) => <Pressable key={title} accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => setError('Could not open the browser.'))} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14, backgroundColor: colors.surface }}>
        <Text style={{ color: colors.ink, fontSize: 16 }}>{title}</Text>
        <Text style={{ color: colors.green, fontSize: 13 }}>Open official source</Text>
      </Pressable>)}
    </>}

    {tab === 'investment' && <>
      {scenarioFields.map(field => <Field key={field.key} label={field.label} value={values[field.key]} onChangeText={value => setValues(current => ({ ...current, [field.key]: value }))} keyboardType="decimal-pad" />)}
      <Actions onReset={() => setValues(defaults)} />
      {!!scenarioError && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{scenarioError}</Text>}
      {!scenarioError && scenarios.map(result => <Results key={result.label} title={`${result.label} · ${result.rate}% annually`}
        summary={`${result.label} scenario at ${result.rate}% a year over ${values.years} years\nSale value: ${formatInr(result.gross)}\nNet sale after costs: ${formatInr(result.netSale)}\nProfit: ${formatInr(result.profit)}\nIllustrative outcome, not a forecast.`}
        rows={[{ label: 'Profit', value: formatInr(result.profit), strong: true }, { label: 'Sale value', value: formatInr(result.gross) }, { label: 'Net sale after costs', value: formatInr(result.netSale) }, { label: 'Rental income', value: formatInr(result.rent) }, { label: 'Upfront costs', value: formatInr(result.upfront) }, { label: 'Holding costs', value: formatInr(result.holdingCosts) }, { label: 'Net sale in today\u2019s money', value: formatInr(result.realNetSale) }]} />)}
      {!scenarioError && <Text style={{ color: colors.muted, fontSize: 13 }}>Illustrative outcomes, not forecasts. Nearby landmarks and plot codes do not determine these rates.</Text>}
    </>}
  </CalculatorScreen>;
}
