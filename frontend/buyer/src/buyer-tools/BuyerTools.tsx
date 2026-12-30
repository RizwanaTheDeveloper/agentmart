import { gradients } from '../palette';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import ToolsView from './ToolsView';
import { toolsDocument } from './document';
import { storageKey } from './bridge';
import { colors, themed } from '../theme';
import { useAppPrefs } from '../app-preferences';
import { t } from '../i18n';

// The Map, CRDA plots and legal notes pages: one Buyer tools document opened at the page's own section.
export default function BuyerTools({ destination }: { destination: 'map' | 'legal' | 'crda' }) {
  useAppPrefs(); // Settings changes language in place, without this screen being rebuilt.
  const [channel] = useState(() => `buyer-tools-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const showError = useCallback((message: string) => setError(message), []);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey).then(raw => {
      const data = raw ? JSON.parse(raw) : {};
      if (!data || typeof data !== 'object' || Array.isArray(data) || Object.values(data).some(value => typeof value !== 'string')) throw Error('Invalid tools storage');
      if (active) setHtml(toolsDocument(data, channel));
    }).catch(() => { if (active) setError(t('Could not load Buyer tools data. Your existing Buyer workspace is unaffected.')); });
    return () => { active = false; };
  }, [channel]);
  return <SafeAreaView edges={['left', 'right']} style={s.screen}>
    {destination === 'crda' && <View style={s.intro}><Text style={s.title}>{t('CRDA plots')}</Text><Text style={s.note}>{t('Search CRDA plot references, preview imports and view parcel details. References do not establish ownership or sale availability.')}</Text></View>}
    {!!error && <View style={s.error}><Text style={s.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setError('')} style={s.dismiss}><Text>{t('Dismiss')}</Text></Pressable></View>}
    {html ? <ToolsView html={html} channel={channel} destination={destination} onError={showError} /> : !error && <ActivityIndicator color={colors.green} style={{ marginTop: 30 }} accessibilityLabel={t('Loading Buyer tools')} />}
  </SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, minHeight: 0, backgroundColor: colors.background },
  intro: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line, gap: 5 },
  title: { color: colors.green, fontSize: 22, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 18, color: colors.muted },
  error: { flexDirection: 'row', padding: 12, gap: 10, backgroundColor: colors.paleGold, alignItems: 'center' },
  errorText: { flex: 1, color: colors.ink, fontSize: 13 },
  ecWrap: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  ecButton: { minHeight: 46, borderRadius: 12, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  ecButtonText: { color: 'white', fontWeight: '700', fontSize: 15 },
  dismiss: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
}));
