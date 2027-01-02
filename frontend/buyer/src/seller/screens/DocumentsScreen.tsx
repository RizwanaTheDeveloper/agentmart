// Seller Studio's Documents page in React Native. It follows seller/app/studio.tsx (page === 'Documents').
// Uploading and deleting open Seller Studio's own forms; downloading saves the file with the phone's share sheet.
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { fetch as nativeFetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import { isAdmin } from '../../../../shared/seller-lib/access';
import type { Item, WorkspaceData } from '../../../../shared/seller-lib/model';
import { font, palettes } from '../lib/theme';

type Props = { data: WorkspaceData; origin: string; theme: 'light' | 'dark'; language: string; onUpload: () => void; onDelete: (row: number) => void };

// Colours only this page uses.
const extra = {
  light: { rule: '#EDE3F1', text: '#6F6A88', chip: '#FFFFFF', tones: ['#6534DC', '#D63ABD', '#3B8FE8', '#C76A12', '#187D68'], tiles: ['#F1EBFE', '#FDEAF6', '#E6F1FD', '#FFF0E0', '#E3F5EF'] },
  dark: { rule: '#46364F', text: '#B7AFC8', chip: '#33243D', tones: ['#A88BFF', '#F07BD6', '#7DB8F5', '#F5BE7D', '#7FD6BD'], tiles: ['#35244C', '#411F37', '#1D2F44', '#3F2D1C', '#1C3A33'] },
};

// The types the upload form offers, each with its icon and its colour (a place in the lists above).
const types: { name: string; icon: React.ComponentProps<typeof Feather>['name']; tone: number }[] = [
  { name: 'Title document', icon: 'file-text', tone: 0 },
  { name: 'Encumbrance record', icon: 'shield', tone: 2 },
  { name: 'Approval', icon: 'check-circle', tone: 4 },
  { name: 'RERA reference', icon: 'award', tone: 1 },
  { name: 'Occupancy certificate', icon: 'home', tone: 3 },
  { name: 'Layout', icon: 'grid', tone: 2 },
  { name: 'Other', icon: 'folder', tone: 0 },
];
const typeOf = (label: string) => types.find(type => type.name === label) ?? types[types.length - 1];

// PDF · 320 KB · 2 Jan 2027, with only what the record holds.
function details(doc: Item, language: string) {
  const format = doc.mime === 'application/pdf' ? 'PDF' : doc.mime === 'image/png' ? 'PNG' : doc.mime === 'image/jpeg' ? 'JPEG' : '';
  const size = Number(doc.size) > 0 ? `${Math.max(1, Math.round(Number(doc.size) / 1024))} KB` : '';
  const added = new Date(doc.created);
  const date = Number.isNaN(added.getTime()) ? '' : added.toLocaleDateString(language === 'en' ? 'en-IN' : `${language}-IN`, { day: 'numeric', month: 'short', year: 'numeric' });
  return [format, size, date].filter(Boolean).join('  ·  ');
}

export default function DocumentsScreen({ data, origin, theme, language, onUpload, onDelete }: Props) {
  const c = palettes[theme], x = extra[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const [error, setError] = useState('');
  const records = data.records || [], documents = records.filter(r => r.kind === 'document');
  const [picked, setPicked] = useState('');
  const used = types.map(type => ({ ...type, count: documents.filter(d => typeOf(d.label) === type).length })).filter(type => type.count);
  // A type whose last document was deleted no longer filters the list.
  const shown = used.some(type => type.name === picked) ? picked : '';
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

  const chip = (name: string, count: number) => {
    const on = shown === name;
    return <Pressable key={name || 'all'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPicked(name)} style={[s.chip, { backgroundColor: on ? c.violet : x.chip, borderColor: on ? c.violet : c.line }, on && { backgroundImage: c.fill }]}>
      <Text style={[s.chipText, { color: on ? '#FFFFFF' : c.ink }]}>{t(name || 'All')}</Text><Text style={[s.chipText, { color: on ? '#FFFFFF' : x.text }]}>{count}</Text>
    </Pressable>;
  };

  return <ScrollView style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <View style={[s.band, { backgroundImage: 'linear-gradient(135deg, #7B4BEA, #5326C4)', backgroundColor: '#5326C4', boxShadow: c.shadow }]}>
      <View style={[s.bubble, s.bubbleTop]} /><View style={[s.bubble, s.bubbleBottom]} />
      <View style={s.bandIcon}><Feather name="folder" size={23} color="#5326C4" /></View>
      <Text accessibilityRole="header" style={s.bandTitle}>{t('Documents')}</Text>
    </View>
    <Text style={[s.help, { color: x.text }]}>{t('Keep title deeds, approvals, layouts and other source files with their properties.')}</Text>
    {!!error && <Text accessibilityRole="alert" style={[s.error, { color: c.pink }]}>{error}</Text>}

    {!documents.length ? <View style={[s.empty, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <FolderArt />
      <Text style={[s.emptyTitle, { color: c.ink }]}>{t('An organized place for your documents')}</Text>
      {admin && <>
        <Pressable accessibilityRole="button" onPress={onUpload} style={({ pressed }) => [s.upload, { backgroundImage: c.fill, backgroundColor: c.violet }, pressed && s.pressed]}><Feather name="upload" size={18} color="#FFFFFF" /><Text style={s.uploadText}>{t('Upload document')}</Text></Pressable>
        <Text style={[s.note, { color: x.text }]}>{t('PDF, JPEG or PNG, below 500 KiB.')}</Text>
      </>}
    </View> : <>
      {admin && <Pressable accessibilityRole="button" onPress={onUpload} style={({ pressed }) => [s.upload, { backgroundImage: c.fill, backgroundColor: c.violet }, pressed && s.pressed]}><Feather name="upload" size={18} color="#FFFFFF" /><Text style={s.uploadText}>{t('Upload document')}</Text></Pressable>}
      {used.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chips} contentContainerStyle={s.chipRow}>{chip('', documents.length)}{used.map(type => chip(type.name, type.count))}</ScrollView>}
      <View style={s.list}>{documents.map((d, row) => {
        const type = typeOf(d.label);
        if (shown && type.name !== shown) return null;
        const property = records.find(r => r.kind === 'property' && r.id === d.propertyId)?.title;
        return <View key={d.id} style={[s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
          <View style={s.cardTop}>
            <View style={[s.tile, { backgroundColor: x.tiles[type.tone] }]}><Feather name={type.icon} size={22} color={x.tones[type.tone]} /></View>
            <View style={s.names}>
              <Text style={[s.label, { color: c.ink }]}>{t(String(d.label))}</Text>
              {!!property && <View style={s.property}><Feather name="map-pin" size={12} color={c.violet} /><Text numberOfLines={1} style={[s.propertyText, { color: c.violet }]}>{String(property)}</Text></View>}
              <Text numberOfLines={1} ellipsizeMode="middle" style={[s.small, { color: x.text }]}>{d.filename}</Text>
            </View>
          </View>
          <View style={[s.cardFoot, { borderColor: x.rule }]}>
            <Text style={[s.small, s.details, { color: x.text }]}>{details(d, language)}</Text>
            {admin && <>
              <Pressable accessibilityRole="button" accessibilityLabel={`Download ${d.filename}`} onPress={() => void download(d)} style={({ pressed }) => [s.iconButton, { backgroundColor: x.tiles[0] }, pressed && s.pressed]}><Feather name="download" size={18} color={x.tones[0]} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${d.filename}`} onPress={() => onDelete(row)} style={({ pressed }) => [s.iconButton, { backgroundColor: x.tiles[1] }, pressed && s.pressed]}><Feather name="trash-2" size={17} color={x.tones[1]} /></Pressable>
            </>}
          </View>
        </View>;
      })}</View>
    </>}
  </ScrollView>;
}

// An open folder with papers in it.
function FolderArt() {
  return <Svg width={132} height={104} viewBox="0 0 132 104">
    <Path d="M16 24a8 8 0 0 1 8-8h24l10 10h50a8 8 0 0 1 8 8v52a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8Z" fill="#B79CF7" />
    <Rect x={30} y={12} width={44} height={60} rx={6} fill="#FBE3F4" transform="rotate(-7 52 42)" />
    <Rect x={56} y={6} width={46} height={64} rx={6} fill="#F4EEFF" transform="rotate(5 79 38)" />
    <Path d="M67 19h16M66 28h26M65 37h26" stroke="#B9A2F2" strokeWidth={4} strokeLinecap="round" />
    <Path d="M10 52a7 7 0 0 1 7-8h98a7 7 0 0 1 7 8l-6 38a8 8 0 0 1-8 7H24a8 8 0 0 1-8-7Z" fill="#7C4BE8" />
    <Circle cx={66} cy={70} r={15} fill="#FFFFFF" />
    <Path d="m59 70 5 5 9-10" stroke="#6534DC" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 100 },
  error: { fontFamily: font, fontSize: 14, marginBottom: 12, paddingHorizontal: 10 },
  pressed: { opacity: 0.75 },
  band: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 26, overflow: 'hidden' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)' },
  bubbleTop: { width: 130, height: 130, top: -42, right: -8 },
  bubbleBottom: { width: 76, height: 76, bottom: -38, right: 68 },
  bandIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  bandTitle: { flex: 1, fontFamily: font, color: '#FFFFFF', fontSize: 19, fontWeight: '700', lineHeight: 27 },
  help: { fontFamily: font, fontSize: 14, lineHeight: 20, marginTop: 10, marginBottom: 18, paddingHorizontal: 6 },
  empty: { alignItems: 'center', borderWidth: 1, borderRadius: 26, paddingTop: 26, paddingHorizontal: 18, paddingBottom: 18 },
  emptyTitle: { fontFamily: font, fontSize: 17, fontWeight: '800', lineHeight: 24, textAlign: 'center', marginTop: 14, marginBottom: 18 },
  note: { fontFamily: font, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  upload: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', minHeight: 50, paddingHorizontal: 16, borderRadius: 16, marginBottom: 14 },
  uploadText: { fontFamily: font, color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  chips: { marginHorizontal: -16, marginBottom: 14, flexGrow: 0 },
  chipRow: { gap: 8, paddingHorizontal: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 15, borderWidth: 1, borderRadius: 999 },
  chipText: { fontFamily: font, fontSize: 13, fontWeight: '700' },
  list: { gap: 14 },
  card: { borderWidth: 1, borderRadius: 22, paddingTop: 14, paddingHorizontal: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  tile: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  names: { flex: 1, gap: 3 },
  label: { fontFamily: font, fontSize: 15, fontWeight: '800', lineHeight: 21 },
  property: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  propertyText: { flexShrink: 1, fontFamily: font, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  small: { fontFamily: font, fontSize: 12, lineHeight: 18 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, marginTop: 13, paddingVertical: 9 },
  details: { flex: 1 },
  iconButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
