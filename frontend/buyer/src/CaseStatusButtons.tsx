import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { courtCaseLines, courtCnr, type CourtCase } from '../../shared/court-case';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { courtCaseEnabled, courtCaseLookup } from './register';
import { useBuyerAuth } from './state';
import { colors, themed } from './theme';

// The listed cases that carry a CNR number, each with its latest status from eCourts, loaded as soon as the list
// shows. Each new lookup uses paid credit and counts towards the daily limit. Nothing shows when no case has one.
export default function CaseStatusButtons({ cases }: { cases: unknown[] }) {
  const [enabled, setEnabled] = useState(false);
  const numbers = [...new Set(cases.map(x => courtCnr(String((x as { cnr?: unknown } | null)?.cnr || ''))).filter((x): x is string => !!x))];
  useEffect(() => { void courtCaseEnabled().then(setEnabled); }, []);
  if (!enabled || !numbers.length) return null;
  return <>{numbers.map(cnr => <CaseStatus key={cnr} cnr={cnr} />)}</>;
}

function CaseStatus({ cnr }: { cnr: string }) {
  const auth = useBuyerAuth();
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [found, setFound] = useState<CourtCase | null>(null);
  const run = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { setFound(await courtCaseLookup(cnr, await auth.getToken())); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not load this record. Try again later.')); }
    finally { setBusy(false); }
  };
  // Once per case, when it first shows. A failed lookup leaves the button, to try again.
  const started = useRef(false);
  useEffect(() => { if (started.current) return; started.current = true; void Promise.resolve().then(run); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <View style={s.box}>
    {!found && !busy && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run()} style={[s.button, busy && { opacity: 0.6 }]}>
      <Ionicons name="briefcase-outline" size={16} color={colors.green} /><Text style={s.link}>{t('Latest status from eCourts')} · {cnr}</Text>
    </Pressable>}
    {busy && <ActivityIndicator color={colors.green} />}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {found && <>
      <Text style={s.title}>{cnr}</Text>
      {courtCaseLines(found).map(([label, value]) => <View key={label} style={s.line}><Text style={s.key}>{t(label)}</Text><Text style={s.value}>{value}</Text></View>)}
    </>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  box: { gap: 8 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.soft },
  link: { flexShrink: 1, color: colors.green, fontWeight: '700', fontSize: 13 },
  title: { fontSize: 13, fontWeight: '800', color: colors.green },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  key: { width: '40%', fontSize: 13, lineHeight: 18, color: colors.muted },
  value: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  error: { fontSize: 14, color: colors.danger },
}));
