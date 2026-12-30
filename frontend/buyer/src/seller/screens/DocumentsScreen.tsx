// Seller Studio's Documents page in React Native. It follows seller/app/studio.tsx (page === 'Documents').
// Uploading and deleting open Seller Studio's own forms; downloading saves the file with the phone's share sheet.
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { fetch as nativeFetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { loadTranslations, translateText } from '../../../../seller/lib/seller-i18n';
import { isAdmin } from '../../../../seller/lib/access';
import type { Item, WorkspaceData } from '../../../../seller/lib/model';
import PageHeading from '../components/PageHeading';
import { font, palettes } from '../lib/theme';

type Props = { data: WorkspaceData; origin: string; theme: 'light' | 'dark'; language: string; onUpload: () => void; onDelete: (row: number) => void };

// Colours only this page uses.
const extra = {
  light: { head: '#FDECF3', headText: '#6534DC', rule: '#EDE3F1', cell: '#66707C', small: '#8C939C', tile: '#F1EBFE', icon: '#716B82', text: '#7C7791' },
  dark: { head: '#33243D', headText: '#A88BFF', rule: '#46364F', cell: '#949DA7', small: '#7A828D', tile: '#35244C', icon: '#A28AAD', text: '#B7AFC8' },
};

export default function DocumentsScreen({ data, origin, theme, language, onUpload, onDelete }: Props) {
  const c = palettes[theme], x = extra[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const [error, setError] = useState('');
  const documents = (data.records || []).filter(r => r.kind === 'document');
  const admin = isAdmin(data.user.role || '');

  async function download(doc: Item) {
    try {
      setError('');
      if (data.demo) throw Error('Sample files are not downloadable.');
      const reply = await nativeFetch(`${origin}/api/workspace`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'download', id: doc.id, version: doc.version }), credentials: 'include' });
      if (!reply.ok) throw Error(((await reply.json().catch(() => ({}))) as { error?: string }).error || 'Could not download the file.');
      if (Platform.OS === 'web' || !await Sharing.isAvailableAsync()) throw Error('This phone cannot share files.');
      const file = new File(Paths.cache, String((doc as any).filename || 'document').replace(/[\\/:*?"<>|]/g, '_'));
      file.create({ overwrite: true });
      file.write(new Uint8Array(await reply.arrayBuffer()));
      await Sharing.shareAsync(file.uri);
    } catch (e) { setError(t((e as Error).message)); }
  }

  return <ScrollView style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <PageHeading title={t('Documents')} theme={theme} action={admin ? { label: t('Upload document'), icon: 'plus', onPress: onUpload } : undefined} />
    {!!error && <Text accessibilityRole="alert" style={[s.error, { color: c.pink }]}>{error}</Text>}
    <View style={[s.panel, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={[s.head, { backgroundColor: x.head, borderColor: x.rule }]}><Text style={[s.th, s.first, { color: x.headText }]}>{t('Document')}</Text><Text style={[s.th, s.actions, { color: x.headText }]}>{t('Actions')}</Text></View>
      {documents.map((d: any, i) => <View key={d.id} style={[s.tr, i > 0 && { borderTopWidth: 1, borderColor: x.rule }]}>
        <View style={[s.first, s.fileCell]}>
          <View style={[s.tile, { backgroundColor: x.tile }]}><Feather name="file-text" size={23} color={c.violet} /></View>
          <View style={s.names}><Text style={[s.label, { color: x.cell }]}>{d.label}</Text><Text style={[s.filename, { color: x.small }]}>{d.filename}</Text></View>
        </View>
        <View style={[s.actions, s.buttons]}>{admin && <>
          <Pressable accessibilityRole="button" accessibilityLabel={`Download ${d.filename}`} onPress={() => void download(d)} style={s.iconButton}><Feather name="download" size={18} color={x.icon} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${d.filename}`} onPress={() => onDelete(i)} style={s.iconButton}><Feather name="trash-2" size={17} color={x.icon} /></Pressable>
        </>}</View>
      </View>)}
      {!documents.length && <View style={s.empty}>
        <View style={[s.emptyIcon, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Ionicons name="business-outline" size={28} color="#FFFFFF" /></View>
        <Text style={[s.emptyTitle, { color: c.ink }]}>{t('An organized place for your documents')}</Text>
        <Text style={[s.emptyText, { color: x.text }]}>{t('Keep title deeds, approvals, layouts and other source files with their properties.')}</Text>
        {admin && <Pressable accessibilityRole="button" onPress={onUpload} style={[s.emptyButton, { backgroundImage: c.fill, backgroundColor: c.violet }]}><Feather name="upload" size={17} color="#FFFFFF" /><Text style={s.emptyButtonText}>{t('Upload document')}</Text></Pressable>}
      </View>}
    </View>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  error: { fontFamily: font, fontSize: 14, marginBottom: 12, paddingHorizontal: 10 },
  panel: { borderWidth: 1, borderRadius: 26, overflow: 'hidden' },
  head: { flexDirection: 'row', borderBottomWidth: 1 },
  th: { fontFamily: font, fontSize: 12.48, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', paddingVertical: 12, paddingHorizontal: 14 },
  first: { flex: 54 },
  actions: { flex: 46 },
  tr: { flexDirection: 'row', alignItems: 'center' },
  fileCell: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  tile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  names: { flex: 1 },
  label: { fontFamily: font, fontSize: 14, fontWeight: '500', lineHeight: 21 },
  filename: { fontFamily: font, fontSize: 12, lineHeight: 18, marginTop: 4 },
  buttons: { flexDirection: 'row', gap: 12, paddingHorizontal: 14 },
  iconButton: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 12, paddingTop: 22, paddingHorizontal: 16, paddingBottom: 24 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 12, boxShadow: '0 14px 26px -14px rgba(101,52,220,0.7)' },
  emptyTitle: { fontFamily: font, fontSize: 14, fontWeight: '800', lineHeight: 21, textAlign: 'center' },
  emptyText: { fontFamily: font, fontSize: 13, lineHeight: 20.8, textAlign: 'center' },
  emptyButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, marginTop: 9 },
  emptyButtonText: { fontFamily: font, color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
