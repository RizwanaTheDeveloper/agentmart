// Legal checks in the native seller app: check a plot, check a court case by its CNR, and look up one record
// (RERA agent, building plan, property tax or housing society). Answers come from the seller server, which keeps the
// government keys. The wording and the arithmetic are shared with the web app (frontend/shared).
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppText as Text } from '../AppText';
import { authClient } from '../auth/client';
import { CalculatorScreen } from '../calculators/CalculatorScreen';
import { Field, Segment } from '../calculators/ui';
import { Chip, Primary } from '../components';
import Dropdown from '../Dropdown';
import { colors } from '../theme';
import { courtCaseLines, courtCaseNote, courtCnr, type CourtCase } from '../../../shared/court-case';
import { legalDisclaimer, legalSections, type LegalAnswer, type LegalSection, type LegalText } from '../../../shared/legal-report';
import { lookupKinds, lookupSection, type LookupAnswer, type LookupKind, type LookupSection } from '../../../shared/record-lookup';
import { indianStates } from '../../../shared/states';
import { sellerApi } from './seller-api';

type Tone = LegalSection['tone'];
const toneIcon: Record<Tone, 'alert-circle' | 'checkmark-circle' | 'information-circle'> = { warn: 'alert-circle', clear: 'checkmark-circle', info: 'information-circle' };
const toneColor: Record<Tone, string> = { warn: '#b4530a', clear: '#15803d', info: '#5b5bd6' };
const fill = (text: string, values?: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (whole, name: string) => (values && name in values ? String(values[name]) : whole));
const message = (error: unknown) => (error as Error).message || 'Could not load this record. Try again later.';

// One answer section: an icon for its tone, the summary, and the items underneath.
function Section({ section }: { section: LegalSection | LookupSection }) {
  const lines: LegalText[] = 'lines' in section ? section.lines : [];
  return <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
    <Ionicons name={toneIcon[section.tone]} size={20} color={toneColor[section.tone]} style={{ marginTop: 2 }} />
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ color: colors.ink, fontSize: 16 }}>{section.title}</Text>
      <Text style={{ color: colors.ink, fontSize: 15, fontWeight: section.tone === 'warn' ? '700' : '400' }}>{fill(section.summary.text, section.summary.values)}</Text>
      {section.items.map((item, index) => <Text key={index} style={{ color: colors.muted, fontSize: 14 }}>• {item}</Text>)}
      {lines.map((line, index) => <Text key={'l' + index} style={{ color: colors.muted, fontSize: 14 }}>• {fill(line.text, line.values)}</Text>)}
    </View>
  </View>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 16, gap: 12, backgroundColor: colors.surface }}>
    <Text style={{ color: colors.ink, fontSize: 18 }}>{title}</Text>
    {children}
  </View>;
}

// Checks a plot for restricted land, acquisition and court cases. Uses the seller's own sign-in.
function PlotCheck() {
  const [state, setState] = useState('Andhra Pradesh');
  const [village, setVillage] = useState('');
  const [survey, setSurvey] = useState('');
  const [rera, setRera] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<LegalAnswer | null>(null);
  const [asked, setAsked] = useState<Record<string, string>>({});

  async function check(query: Record<string, string>) {
    setBusy(true); setError(''); setAnswer(null); setAsked(query);
    try {
      const token = (await authClient.freshToken()) || '';
      const data = await sellerApi<LegalAnswer>('buyer/register/legal?' + new URLSearchParams(query), { token });
      setAnswer(data);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  const report = answer?.report, choices = answer?.choices;
  return <Panel title="Check a plot">
    <Text style={{ color: colors.muted, fontSize: 14 }}>Check a plot for restricted land, land acquisition and court cases before you list it.</Text>
    <Dropdown title="State" value={state} onChange={setState} options={indianStates.map(s => ({ value: s, label: s }))} />
    <Field label="Revenue village" value={village} onChangeText={setVillage} keyboardType="default" hint="e.g. Rayapudi" />
    <Field label="Survey number" value={survey} onChangeText={setSurvey} keyboardType="default" hint="e.g. 123/2A" />
    <Field label="RERA number (optional)" value={rera} onChangeText={setRera} keyboardType="default" />
    <Primary label={busy ? 'Checking records…' : 'Check this plot'} disabled={busy || village.trim().length < 3}
      onPress={() => void check({ state, village: village.trim(), survey: survey.trim(), rera: rera.trim() })} />
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
    {choices && <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink, fontSize: 16 }}>{choices.length ? 'Choose the village' : 'Village not found'}</Text>
      {!choices.length && <Text style={{ color: colors.muted, fontSize: 14 }}>Check the spelling, or try the official revenue village name from the documents.</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {choices.map(c => <Chip key={c.lgd} small label={[c.name, c.mandal, c.district].filter(Boolean).join(', ')} active={false} onPress={() => void check({ ...asked, lgd: String(c.lgd) })} />)}
      </View>
    </View>}
    {report && <View style={{ gap: 4 }}>
      <Text style={{ color: colors.ink, fontSize: 16 }}>{[report.survey && 'Survey no. ' + report.survey, report.village, report.mandal, report.district, report.state].filter(Boolean).join(', ')}</Text>
      {legalSections(report).map(section => <Section key={section.key} section={section} />)}
      <Text style={{ color: colors.muted, fontSize: 12 }}>{legalDisclaimer}</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{report.source}{report.fetchedAt ? ' · ' + report.fetchedAt.slice(0, 10) : ''}</Text>
    </View>}
  </Panel>;
}

// A court case by its CNR number (eCourtsIndia), through the seller server.
function CourtCaseCheck() {
  const [cnr, setCnr] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<CourtCase | null>(null);

  async function check() {
    const value = courtCnr(cnr);
    setFound(null);
    if (!value) { setError('Enter the 16-character CNR number, such as APGN010001232024.'); return; }
    setBusy(true); setError('');
    try {
      const token = (await authClient.freshToken()) || '';
      setFound(await sellerApi<CourtCase>('buyer/court/case?' + new URLSearchParams({ cnr: value }), { token }));
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  return <Panel title="Court case status">
    <Text style={{ color: colors.muted, fontSize: 14 }}>Enter the CNR number printed on the case papers to see its status and hearing dates.</Text>
    <Field label="CNR number" value={cnr} onChangeText={setCnr} keyboardType="default" hint="e.g. APGN010001232024" />
    <Primary label={busy ? 'Checking records…' : 'Check this case'} disabled={busy} onPress={() => void check()} />
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
    {found && <View style={{ gap: 6 }}>
      {courtCaseLines(found).map(([label, value]) => <Text key={label} style={{ color: colors.ink, fontSize: 15 }}><Text style={{ fontWeight: '700' }}>{label}: </Text>{value}</Text>)}
      {found.hearings.length > 0 && <>
        <Text style={{ color: colors.ink, fontSize: 16 }}>Hearing history</Text>
        {found.hearings.map((hearing, index) => <Text key={index} style={{ color: colors.muted, fontSize: 14 }}>• {[hearing.date, hearing.purpose].filter(Boolean).join(' · ')}</Text>)}
      </>}
      <Text style={{ color: colors.muted, fontSize: 12 }}>{courtCaseNote}</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{found.source}{found.fetchedAt ? ' · ' + found.fetchedAt.slice(0, 10) : ''}</Text>
    </View>}
  </Panel>;
}

// One record by its number: a RERA agent, a building plan, a property-tax record, or the housing societies of a city.
function RecordCheck() {
  const [kind, setKind] = useState<LookupKind>('agent');
  const [state, setState] = useState('Andhra Pradesh');
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<LookupAnswer | null>(null);
  const chosen = lookupKinds.find(x => x.kind === kind)!;

  async function check() {
    setBusy(true); setError(''); setAnswer(null);
    try {
      const token = (await authClient.freshToken()) || '';
      setAnswer(await sellerApi<LookupAnswer>('buyer/register/lookup?' + new URLSearchParams({ kind, state, number: number.trim() }), { token }));
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  return <Panel title="More checks">
    <Segment options={lookupKinds.map(x => ({ value: x.kind, label: x.label }))} value={kind} onChange={next => { setKind(next); setAnswer(null); setError(''); }} />
    <Dropdown title="State" value={state} onChange={setState} options={indianStates.map(s => ({ value: s, label: s }))} />
    <Field key={kind} label={chosen.field} value={number} onChangeText={setNumber} keyboardType="default" hint={chosen.example} />
    <Primary label={busy ? 'Checking records…' : 'Check this record'} disabled={busy || number.trim().length < 3} onPress={() => void check()} />
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
    {answer && <View style={{ gap: 4 }}>
      <Section section={lookupSection(answer)} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>{answer.source}{answer.fetchedAt ? ' · ' + answer.fetchedAt.slice(0, 10) : ''}</Text>
    </View>}
  </Panel>;
}

// The three legal panels, as in the web app's Legal search. Research embeds them; use SellerLegalCheck for a screen of its own.
export function LegalChecks() {
  return <>
    <PlotCheck />
    <CourtCaseCheck />
    <RecordCheck />
  </>;
}

export default function SellerLegalCheck() {
  return <CalculatorScreen>
    <Text style={{ color: colors.ink, fontSize: 24 }}>Legal checks</Text>
    <LegalChecks />
  </CalculatorScreen>;
}
