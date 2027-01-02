// The upload and delete sheets of the Documents page (seller/app/studio.tsx), saving straight to the server.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { File } from 'expo-file-system';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import type { Item } from '../../../../shared/seller-lib/model';
import Select, { inputColors } from './Select';
import { font } from '../lib/theme';
import SellerDialog, { dialogColours } from './SellerDialog';

type Perform = (action: string, values: object) => Promise<unknown>;
type Base = { theme: 'light' | 'dark'; language: string; perform: Perform; onClose: () => void };
const kinds = ['Title document', 'Encumbrance record', 'Approval', 'RERA reference', 'Occupancy certificate', 'Layout', 'Other'];

// One save at a time; the server's reason is shown when it refuses.
function useSave(onClose: () => void) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function save(work: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await work(); onClose(); } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return { busy, error, setError, save };
}

export function UploadDocument({ properties, theme, language, perform, onClose }: Base & { properties: Item[] }) {
  const x = dialogColours[theme], field = inputColors[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const [property, setProperty] = useState(''), [label, setLabel] = useState(kinds[0]), [file, setFile] = useState<File | null>(null);
  const { busy, error, setError, save } = useSave(onClose);

  async function choose() {
    try { const picked = await File.pickFileAsync({ mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'] }); if (!picked.canceled) { setFile(picked.result); setError(''); } }
    catch { setError(t('Could not open the file.')); }
  }
  function upload() {
    if (!property) { setError(t('Select a property')); return; }
    if (!file?.size || file.size > 512000) { setError(t('Choose a file below 500 KiB.')); return; }
    void save(async () => perform('document', { propertyId: property, label, filename: file.name, mime: file.type, data: await file.base64() }));
  }

  return <SellerDialog title={t('Upload a private document')} theme={theme} onClose={onClose}>
    <Text style={[s.intro, { color: x.text }]}>{t('PDF, JPEG or PNG, below 500 KiB.')}</Text>
    <View style={s.field}><Select label={`${t('Property')} *`} theme={theme} radius={14} value={property} onChange={setProperty} options={[{ value: '', label: t('Select a property') }, ...properties.map(p => ({ value: p.id, label: String(p.title) }))]} /></View>
    <View style={s.field}><Select label={`${t('Document type')} *`} theme={theme} radius={14} value={label} onChange={setLabel} options={kinds.map(kind => ({ value: kind, label: t(kind) }))} /></View>
    <View style={[s.field, s.fileField]}>
      <Text style={[s.fieldLabel, { color: field.field }]}>{t('Private document')} *</Text>
      <Pressable accessibilityRole="button" onPress={() => void choose()} style={[s.file, { backgroundColor: field.input, borderColor: field.line }]}>
        <Text style={[s.choose, { backgroundColor: x.quiet, color: x.quietText }]}>{t('Choose File')}</Text><Text numberOfLines={1} style={[s.fileName, { color: field.text }]}>{file?.name ?? t('No file chosen')}</Text>
      </Pressable>
    </View>
    {!!error && <Text accessibilityRole="alert" style={[s.error, { color: x.danger }]}>{error}</Text>}
    <Pressable accessibilityRole="button" disabled={busy} onPress={upload} style={[s.button, { backgroundImage: x.head, backgroundColor: '#6534DC' }, busy && s.busy]}><Feather name="upload" size={16} color="#FFFFFF" /><Text style={s.buttonText}>{t('Upload encrypted file')}</Text></Pressable>
  </SellerDialog>;
}

export function DeleteDocument({ document, theme, language, perform, onClose }: Base & { document: Item }) {
  const x = dialogColours[theme];
  const t = (text: string) => translateText(text, language) ?? text;
  const { busy, error, save } = useSave(onClose);
  return <SellerDialog title={t('Delete this record?')} theme={theme} onClose={onClose}>
    <Text style={[s.intro, { color: x.text }]}>This permanently removes the selected {document.kind}. Related property records must be resolved first.</Text>
    <View style={s.row}>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void save(() => perform('delete', { id: document.id, version: document.version }))} style={[s.button, { backgroundColor: x.danger }, busy && s.busy]}><Text style={s.buttonText}>{t('Delete record')}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onClose} style={[s.button, { backgroundColor: x.quiet, borderColor: x.quietLine }]}><Text style={[s.buttonText, { color: x.quietText }]}>{t('Keep record')}</Text></Pressable>
    </View>
    {!!error && <Text accessibilityRole="alert" style={[s.error, { color: x.danger }]}>{error}</Text>}
  </SellerDialog>;
}

const s = StyleSheet.create({
  intro: { fontFamily: font, fontSize: 14, lineHeight: 23, marginBottom: 20 },
  field: { marginBottom: 12 },
  fileField: { gap: 6 },
  fieldLabel: { fontFamily: font, fontSize: 14, fontWeight: '500' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderRadius: 14 },
  choose: { fontFamily: font, fontSize: 14, fontWeight: '600', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, overflow: 'hidden' },
  fileName: { flex: 1, fontFamily: font, fontSize: 14 },
  error: { fontFamily: font, fontSize: 13, marginBottom: 12, marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingBottom: 9 },
  button: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderWidth: 1, borderColor: 'transparent', borderRadius: 13 },
  buttonText: { fontFamily: font, fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  busy: { opacity: 0.6 },
});
