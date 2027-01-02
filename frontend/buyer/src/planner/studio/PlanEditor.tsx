import { t } from '../../i18n';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors, gradients, themed } from '../../theme';
import type { PlanDoc } from '../model';
import StudioView from './StudioView';

// Asks before throwing work away. Alert has no buttons on web, so the browser's own dialog is used there.
export function confirmDiscard(title: string, message: string, onDiscard: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${t(title)}\n\n${t(message)}`)) onDiscard(); return; }
  Alert.alert(t(title), t(message), [{ text: t('Keep editing'), style: 'cancel' }, { text: t('Discard'), style: 'destructive', onPress: onDiscard }]);
}

// Full-screen 2D editor for a project's design. Done hands the edited document back; back asks before dropping changes.
export default function PlanEditor({ doc, title, mode = '2d', vastu, onDone, onCancel }: { doc: PlanDoc; title: string; mode?: '2d' | '3d'; vastu?: boolean; onDone: (doc: PlanDoc) => void; onCancel: () => void }) {
  const latest = useRef(doc), [changed, setChanged] = useState(false), [error, setError] = useState('');
  const channel = `planner-studio-${useId()}`; // messages from any other page are ignored
  const onChange = useCallback((d: PlanDoc) => { latest.current = d; setChanged(true); }, []);
  const back = useCallback(() => { if (changed) confirmDiscard('Discard your changes?', 'The changes you made in the editor will be lost.', onCancel); else onCancel(); }, [changed, onCancel]);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; }); return () => sub.remove(); }, [back]);
  return <View style={s.screen}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={back} style={s.iconBtn}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <View style={{ flex: 1 }}><Text accessibilityRole="header" numberOfLines={1} style={s.title}>{title}</Text><Text numberOfLines={1} style={s.sub}>{changed ? 'Edited · press Done to keep it' : '2D / 3D plan editor'}</Text></View>
      <Pressable accessibilityRole="button" onPress={() => (changed ? onDone(latest.current) : onCancel())} style={s.done}><Ionicons name="checkmark" size={18} color="#fff" /><Text style={s.doneText}>Done</Text></Pressable>
    </View>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <View style={s.stage}><StudioView doc={doc} channel={channel} mode={mode} vastu={vastu} onChange={onChange} onError={setError} /></View>
  </View>;
}

// themed: rebuilt when the light or dark theme changes, like the planner screen's styles.
const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  iconBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '800', color: colors.ink }, sub: { fontSize: 12, color: colors.muted },
  done: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.fill, backgroundImage: gradients.primary },
  doneText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  error: { color: colors.danger, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.dangerSoft },
  stage: { flex: 1, minHeight: 0 },
}));
