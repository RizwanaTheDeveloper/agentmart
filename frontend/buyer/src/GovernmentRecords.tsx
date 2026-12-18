import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { restrictionName } from '../../shared/legal-report';
import { AppText as Text } from './AppText';
import type { BuyerListing } from './data/listings';
import { t } from './i18n';
import { registerEnabled, registerLand, registerRates, registerRera, registerRestricted, registerVerifySeller, type RegisterEvent, type RegisterLand, type RegisterRates, type RegisterRera, type RegisterRestricted, type RegisterVerify } from './register';
import { colors, themed } from './theme';
import GovernmentReport from './GovernmentReport';

const rupees = (value?: number) => value === undefined ? '' : `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)}`;
const day = (value?: string) => value ? value.slice(0, 10) : '';
type Load<T> = { data?: T; error?: string; loading?: boolean };
const errorText = (error: unknown) => error instanceof Error ? error.message : t('Could not load this record. Try again later.');

// Official-record checks for a listing, from India Property Register: the RERA registration, the government land rate,
// and (for signed-in buyers) the land record of the listed survey number. Hidden when the server has no register key.
export default function GovernmentRecords({ property, token }: { property: BuyerListing; token?: string }) {
  const [enabled, setEnabled] = useState(false);
  const [rera, setRera] = useState<Load<RegisterRera>>({}), [rates, setRates] = useState<Load<RegisterRates>>({}), [land, setLand] = useState<Load<RegisterLand>>({}), [restricted, setRestricted] = useState<RegisterRestricted | null>(null);
  const reraNo = String(property.insights?.rera ?? '').trim(), survey = String(property.survey ?? '').trim();
  useEffect(() => {
    let active = true;
    registerEnabled().then(on => {
      if (!active) return;
      setEnabled(on);
      if (!on) return;
      // RERA and rates are cheap for everyone after the first viewer: the server keeps each answer for days.
      if (reraNo) { setRera({ loading: true }); registerRera(property.id).then(data => active && setRera({ data }), error => active && setRera({ error: errorText(error) })); }
      // An extra warning: when it cannot be loaded, nothing is claimed either way.
      if (/\d/.test(survey)) registerRestricted(property.id).then(data => active && setRestricted(data), () => undefined);
      setRates({ loading: true }); registerRates(property.id).then(data => active && setRates({ data }), error => active && setRates({ error: errorText(error) }));
    });
    return () => { active = false; };
  }, [property.id, reraNo, survey]);
  if (!enabled) return null;
  const openLand = () => {
    if (!token) return;
    setLand({ loading: true });
    registerLand(property.id, token).then(data => setLand({ data }), error => setLand({ error: errorText(error) }));
  };
  const project = rera.data?.project, rateList = rates.data?.rates || [], record = land.data?.record;
  const checked = day(land.data?.fetchedAt || rera.data?.fetchedAt || rates.data?.fetchedAt);
  return <View style={st.box}>
    <Text accessibilityRole="header" style={st.title}>{t('Government records')}</Text>

    {!!restricted?.village && (restricted.entries.length > 0 || restricted.listed > 0) && <View style={st.section}>
      <Text style={st.label}>{t('Restricted land')} · {t('Survey no.')} {restricted.survey}</Text>
      {restricted.entries.length > 0 ? <View accessibilityRole="alert" style={[st.warnBox, { gap: 4 }]}>
        <View style={st.row}><Ionicons name="alert-circle" size={18} color="#9a5b00" /><Text style={[st.warn, { fontWeight: '700' }]}>{t('Survey no. {survey} matches a government restricted list. Do not pay anything until the sub-registrar office confirms it can be sold.', { survey: restricted.survey })}</Text></View>
        {restricted.entries.slice(0, 5).map((x, i) => <Text key={i} style={{ color: '#7a4a00', fontSize: 13, lineHeight: 19 }}>• {[restrictionName(x.kind), x.surveys, x.authority, x.date].filter(Boolean).join(' · ')}</Text>)}
      </View> : <Text style={st.muted}>{t('Survey no. {survey} was not found in the {count} restricted entries for this village. Confirm with the sub-registrar office.', { survey: restricted.survey, count: restricted.listed })}</Text>}
    </View>}

    {!!reraNo && <View style={st.section}>
      <Text style={st.label}>{t('RERA registration')} · {reraNo}</Text>
      {rera.loading ? <ActivityIndicator color={colors.green} style={st.spinner} /> : rera.error ? <Text style={st.muted}>{rera.error}</Text>
        : project ? <View style={st.okBox}>
          <View style={st.row}><Ionicons name="checkmark-circle" size={18} color={colors.green} /><Text style={st.ok}>{t('Found in the {state} RERA register', { state: t(rera.data!.state) })}</Text></View>
          {[[t('Project'), project.name], [t('Promoter'), project.promoter], [t('Status'), project.status], [t('Location'), project.place], [t('Registered'), day(project.registered)], [t('Completion'), day(project.completion)]].filter(([, v]) => v).map(([k, v]) => <Text key={k} style={st.fact}><Text style={st.factKey}>{k}: </Text>{v}</Text>)}
          {!!project.url && <Link url={project.url} />}
        </View>
        : rera.data && <View style={st.warnBox}><View style={st.row}><Ionicons name="alert-circle" size={18} color="#9a5b00" /><Text style={st.warn}>{t('This number was not found in the {state} RERA register. Ask the seller to confirm it.', { state: t(rera.data.state) })}</Text></View></View>}
    </View>}

    <View style={st.section}>
      <Text style={st.label}>{t('Government land rate')}{rates.data?.place ? ` · ${rates.data.place}${rates.data.level === 'district' ? ` (${t('district')})` : ''}` : ''}</Text>
      {rates.loading ? <ActivityIndicator color={colors.green} style={st.spinner} /> : rates.error ? <Text style={st.muted}>{rates.error}</Text>
        : rateList.length ? rateList.slice(0, 8).map((r, i) => <View key={i} style={st.rateRow}>
            <Text style={st.rateUse}>{r.use}{r.zone ? ` · ${r.zone}` : ''}{r.locality ? ` · ${r.locality}` : ''}</Text>
            <Text style={st.rateValue}>{r.rate !== undefined ? rupees(r.rate) : `${rupees(r.low)} – ${rupees(r.high)}`}{r.per ? ` / ${r.per}` : ''}</Text>
            {(r.median !== undefined || r.year || r.source) && <Text style={st.small}>{[r.median !== undefined && r.rate === undefined ? `${t('median')} ${rupees(r.median)}` : '', r.year, r.source].filter(Boolean).join(' · ')}</Text>}
          </View>)
        : rates.data && <Text style={st.muted}>{t('No government rate was found for this area.')}</Text>}
      {rateList.length > 0 && <Text style={st.small}>{t('The government (circle or market) value is used for stamp duty. It is not the selling price.')}</Text>}
    </View>

    {!!property.survey && <View style={st.section}>
      <Text style={st.label}>{t('Land record')} · {t('Survey no.')} {property.survey}</Text>
      {!land.data && !land.loading && (token
        ? <Pressable accessibilityRole="button" onPress={openLand} style={st.button}><Ionicons name="document-text-outline" size={18} color="white" /><Text style={st.buttonText}>{t('View land record')}</Text></Pressable>
        : <Text style={st.muted}>{t('Sign in to view the land record of this plot.')}</Text>)}
      {land.loading && <ActivityIndicator color={colors.green} style={st.spinner} />}
      {!!land.error && <Text style={st.muted}>{land.error}</Text>}
      {land.data && !record && <Text style={st.muted}>{t('No land record was found for survey no. {survey} in {village}.', { survey: land.data.survey, village: land.data.village })}</Text>}
      {record && <View style={{ gap: 8 }}>
        <Text style={st.fact}><Text style={st.factKey}>{t('Village')}: </Text>{record.village}{record.area ? ` · ${record.area}` : ''}</Text>
        <Text style={st.factKey}>{t('Recorded holders')}</Text>
        {record.holders.length ? record.holders.map((h, i) => <Text key={i} style={st.fact}>• {h.name}{h.relation ? `, ${h.relation}` : ''}{h.share ? ` · ${t('share')} ${h.share}` : ''}{h.area ? ` · ${h.area}` : ''}</Text>) : <Text style={st.muted}>{t('No holders are listed.')}</Text>}
        <Events title={t('Mutations')} list={record.mutations} />
        <Events title={t('Registered deeds')} list={record.deeds} />
        <Events title={t('Loans and charges')} list={record.charges} />
        <Events title={t('Court cases')} list={record.courtCases} />
        {!!record.note && <Text style={st.small}>{record.note}</Text>}
        {!!record.url && <Link url={record.url} />}
      </View>}
    </View>}

    {!!property.survey && <VerifySeller propertyId={property.id} token={token} />}

    <GovernmentReport propertyId={property.id} token={token} />

    <Text style={st.small}>{t('Source: India Property Register (an independent service, not a government website){date}. These records are not proof of title: check the original documents and the EC before you pay.', { date: checked ? `, ${t('checked')} ${checked}` : '' })}</Text>
  </View>;
}

// Verify seller: the buyer types the name on the seller's ID and learns only whether it matches an owner in this plot's land record.
// The names themselves never reach the app, and the server allows 10 names a day.
const verdicts: Record<RegisterVerify['result'], { icon: 'checkmark-circle' | 'alert-circle' | 'help-circle'; good: boolean; text: string }> = {
  match: { icon: 'checkmark-circle', good: true, text: '"{name}" matches an owner in the land record of survey no. {survey}, {village}. Still check the sale deed and the EC: the land record may be out of date.' },
  partial: { icon: 'alert-circle', good: false, text: 'Only part of "{name}" matches an owner in the land record. Ask the seller to show their ID and the sale deed, and check that the full name is the same.' },
  nomatch: { icon: 'alert-circle', good: false, text: '"{name}" was not found among the {owners} owner(s) in the land record of survey no. {survey}. Ask the seller how they own it (sale deed, inheritance, GPA) before you pay anything.' },
  unknown: { icon: 'help-circle', good: false, text: 'The owner names in this land record are not in English letters, so they could not be compared. Use "View land record" to read them yourself.' },
  norecord: { icon: 'help-circle', good: false, text: 'No land record was found for survey no. {survey} in {village}, so the name could not be checked.' },
};
function VerifySeller({ propertyId, token }: { propertyId: string; token?: string }) {
  const [name, setName] = useState(''), [answer, setAnswer] = useState<Load<RegisterVerify & { name: string }>>({});
  const valid = /^[A-Za-z][A-Za-z .'-]{2,79}$/.test(name.trim());
  async function check() {
    if (!token || !valid) return;
    const asked = name.trim();
    setAnswer({ loading: true });
    try { setAnswer({ data: { ...(await registerVerifySeller(propertyId, asked, token)), name: asked } }); }
    catch (error) { setAnswer({ error: errorText(error) }); }
  }
  const v = answer.data && verdicts[answer.data.result];
  return <View style={st.section}>
    <Text style={st.label}>{t('Verify seller')}</Text>
    <Text style={st.muted}>{t("Type the seller's name as it is on their ID. We check it against the owners in this plot's land record and only tell you whether it matches.")}</Text>
    {token ? <View style={{ gap: 8 }}>
      <TextInput value={name} onChangeText={setName} onSubmitEditing={() => void check()} placeholder={t('Seller name, e.g. K. Ramesh Kumar')} placeholderTextColor={colors.muted} accessibilityLabel={t('Seller name')} autoCapitalize="words" maxLength={80} returnKeyType="search" style={st.input} />
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !valid || answer.loading }} disabled={!valid || answer.loading} onPress={() => void check()} style={[st.button, (!valid || answer.loading) && { opacity: 0.5 }]}>
        <Ionicons name="person-circle-outline" size={18} color="white" /><Text style={st.buttonText}>{t('Check the name')}</Text>
      </Pressable>
      {!!name.trim() && !valid && <Text style={st.small}>{t('Use English letters only, at least 3.')}</Text>}
    </View> : <Text style={st.muted}>{t('Sign in to verify the seller.')}</Text>}
    {answer.loading && <ActivityIndicator color={colors.green} style={st.spinner} />}
    {!!answer.error && <Text style={st.muted}>{answer.error}</Text>}
    {answer.data && v && <View accessibilityRole="alert" style={v.good ? st.okBox : st.warnBox}><View style={[st.row, { alignItems: 'flex-start' }]}>
      <Ionicons name={v.icon} size={18} color={v.good ? colors.green : '#9a5b00'} />
      <Text style={v.good ? [st.fact, { flex: 1 }] : st.warn}>{t(v.text, { name: answer.data.name, survey: answer.data.survey, village: answer.data.village, owners: answer.data.owners })}</Text>
    </View></View>}
  </View>;
}

function Events({ title, list }: { title: string; list: RegisterEvent[] }) {
  return <View style={{ gap: 2 }}>
    <Text style={st.factKey}>{title}{list.length ? ` (${list.length})` : ''}</Text>
    {list.length ? list.slice(0, 5).map((e, i) => <Text key={i} style={st.fact}>• {[e.title, day(e.date), e.status].filter(Boolean).join(' · ')}</Text>) : <Text style={st.muted}>{t('None listed')}</Text>}
  </View>;
}

function Link({ url }: { url: string }) {
  return <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={st.link}><Text style={st.linkText}>{t('View on India Property Register')}</Text><Ionicons name="open-outline" size={14} color={colors.green} /></Pressable>;
}

const st = themed(() => StyleSheet.create({
  box: { gap: 14, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18, boxShadow: '0 1px 2px rgba(11,31,92,0.05), 0 8px 24px rgba(11,31,92,0.07)' },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  section: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: colors.line },
  label: { fontSize: 13, fontWeight: '700', color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  okBox: { gap: 4, backgroundColor: colors.soft, borderRadius: 12, padding: 12 },
  ok: { flex: 1, fontWeight: '700', color: colors.green },
  warnBox: { backgroundColor: '#fff4e0', borderRadius: 12, padding: 12 },
  warn: { flex: 1, color: '#7a4a00', fontSize: 14, lineHeight: 20 },
  fact: { fontSize: 14, lineHeight: 20, color: colors.ink },
  factKey: { fontSize: 14, fontWeight: '700', color: colors.ink },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  small: { fontSize: 11, lineHeight: 16, color: colors.muted },
  rateRow: { gap: 1 },
  rateUse: { fontSize: 13, color: colors.muted },
  rateValue: { fontSize: 17, fontWeight: '800', color: colors.green },
  spinner: { alignSelf: 'flex-start', marginVertical: 4 },
  button: { flexDirection: 'row', gap: 8, minHeight: 46, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 15 },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, fontSize: 15, color: colors.ink, backgroundColor: colors.surface },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  linkText: { color: colors.green, fontWeight: '700', fontSize: 13 },
}));
