import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import type { BuyerListing } from './data/listings';
import { AppText as Text } from './AppText';
import { registerEnabled, registerLand, type RegisterLand } from './register';
import { useBuyerAuth } from './state';
import { t } from './i18n';
import { colors, themed } from './theme';

// The government land record of this listing's own plot, from India Property Register: owner names, area, and any deeds, mutations, charges and cases.
// It uses only the survey number the seller gave, and only for a signed-in buyer, so it cannot be used to look up other people's land.
const dated = (e: { title: string; date?: string; status?: string }) => [e.title, e.date, e.status].filter(Boolean).join(' · ');

export default function LandRecord({ property: p }: { property: BuyerListing }) {
  const auth = useBuyerAuth();
  const [enabled, setEnabled] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [answer, setAnswer] = useState<RegisterLand | null>(null);
  useEffect(() => { void registerEnabled().then(setEnabled); }, []);
  if (!enabled || !p.survey || !/\d/.test(p.survey)) return null;
  const load = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { setAnswer(await registerLand(p.id, await auth.getToken())); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  const r = answer?.record;
  const list = (title: string, items: { title: string; date?: string; status?: string }[]) => items.length ? <View style={s.block}><Text style={s.sub}>{t(title)}</Text>{items.slice(0, 8).map((e, i) => <Text key={i} style={s.item}>• {dated(e)}</Text>)}</View> : null;
  return <View style={s.card}>
    <View style={s.head}><Ionicons name="document-text-outline" size={18} color={colors.green} /><Text style={s.title}>{t('Land record owners')}</Text></View>
    <Text style={s.muted}>{t('From the government land record for survey no. {survey}. Compare it with the seller’s documents.', { survey: p.survey! })}</Text>
    {!answer && (auth.signedIn
      ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void load()} style={[s.button, busy && { opacity: 0.6 }]}><Text style={s.buttonText}>{busy ? t('Loading record…') : t('Show land record')}</Text></Pressable>
      : <Text style={s.muted}>{t('Sign in as a buyer to see the land record.')}</Text>)}
    {busy && <ActivityIndicator color={colors.green} />}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {answer && !r && <Text style={s.muted}>{t('No land record was found for this survey number. Ask the seller for the Pahani or Adangal.')}</Text>}
    {r && <>
      {!!r.area && <Text style={s.text}>{t('Area')}: {r.area}</Text>}
      <View style={s.block}><Text style={s.sub}>{t('Owners in the record')}</Text>
        {r.holders.length ? r.holders.map((h, i) => <Text key={i} style={s.owner}>{h.name}{[h.relation, h.share, h.area].filter(Boolean).length ? `  (${[h.relation, h.share, h.area].filter(Boolean).join(' · ')})` : ''}</Text>) : <Text style={s.muted}>{t('The record lists no owners.')}</Text>}
      </View>
      {list('Deeds', r.deeds)}{list('Mutations', r.mutations)}{list('Charges and mortgages', r.charges)}{list('Court cases', r.courtCases)}
      {!!r.note && <Text style={s.small}>{r.note}</Text>}
      {!!r.url && <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(r.url!)}><Text style={s.link}>{t('View on India Property Register')}</Text></Pressable>}
      <Text style={s.small}>{answer!.source}{answer!.fetchedAt ? ` · ${answer!.fetchedAt.slice(0, 10)}` : ''}</Text>
      <Text style={s.small}>{t('This is a first check, not legal advice or proof of title. Records can be missing or out of date.')}</Text>
    </>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { borderWidth: 1, borderColor: 'rgba(237,227,241,0.9)', backgroundColor: colors.surface, borderRadius: 22, padding: 18, gap: 10, boxShadow: '0 10px 28px rgba(101,52,220,0.09)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 }, title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  muted: { fontSize: 13, lineHeight: 19, color: colors.muted }, text: { fontSize: 14, color: colors.ink },
  block: { gap: 4, paddingTop: 8, borderTopWidth: 1, borderColor: colors.soft }, sub: { fontSize: 13, fontWeight: '700', color: colors.ink },
  owner: { fontSize: 15, fontWeight: '700', color: colors.ink }, item: { fontSize: 13, lineHeight: 19, color: colors.muted },
  button: { minHeight: 46, borderRadius: 12, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, buttonText: { color: 'white', fontWeight: '700', fontSize: 15 },
  error: { fontSize: 14, color: colors.danger }, link: { color: colors.green, fontWeight: '700', fontSize: 13 }, small: { fontSize: 11, lineHeight: 16, color: colors.muted },
}));
