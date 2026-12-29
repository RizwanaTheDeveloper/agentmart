import Ionicons from '@expo/vector-icons/Ionicons';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Image, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { ApiError, buyerApi } from './api';
import { useBuyer } from './state';
import { colors, themed } from './theme';
import { dateLocale, t } from './i18n';

// Original documents: the buyer asks the seller team, and can view only while an approval is active.
// The viewer blocks screenshots and screen recording (Android; iPhone hides the content from them), shows the buyer's name across the
// document as a watermark, fetches the file fresh each time (nothing is saved on the phone) and closes when the approval ends.
type Access = { status: string; expiresAt: string; count: number; documents: { id: string; label: string; mime: string; size: number }[] };
type Opened = { id: string; label: string; mime: string; data: string; expiresAt: string; viewer: string };

function Viewer({ file, onClose }: { file: Opened; onClose: () => void }) {
  usePreventScreenCapture('original-document');
  const [hidden, setHidden] = useState(AppState.currentState !== 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setHidden(state !== 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const left = Date.parse(file.expiresAt) - Date.now();
    if (!Number.isFinite(left)) return;
    const timer = setTimeout(onClose, Math.max(0, left));
    return () => clearTimeout(timer);
  }, [file.expiresAt, onClose]);
  const stamp = `${file.viewer} · ${new Date().toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · iSmart Realty`;
  const isImage = file.mime.startsWith('image/');
  return <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
    <View style={s.viewer}>
      <View style={s.viewerBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={12} onPress={onClose}><Ionicons name="close" size={26} color="#fff" /></Pressable>
        <Text style={s.viewerTitle} numberOfLines={1}>{file.label}</Text>
      </View>
      <View style={s.viewerBody}>
        {hidden ? <Text style={s.note}>{t('Hidden while the app is in the background.')}</Text>
          : isImage ? <Image source={{ uri: `data:${file.mime};base64,${file.data}` }} resizeMode="contain" style={s.image} />
          : <Text style={s.note}>{t('This file is a PDF. Ask the seller for an image version of the original to view it in the app.')}</Text>}
        {!hidden && <View pointerEvents="none" style={s.markLayer}><View style={s.markGrid}>
          {Array.from({ length: 40 }, (_, i) => <Text key={i} style={s.mark} numberOfLines={1}>{stamp}</Text>)}
        </View></View>}
      </View>
      <Text style={s.viewerFoot}>{t('Protected view. Screenshots and recording are blocked, and this view is logged for the seller.')}</Text>
    </View>
  </Modal>;
}

export default function OriginalDocuments({ propertyId }: { propertyId: string }) {
  const store = useBuyer();
  const token = store.session?.token || '';
  const [access, setAccess] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [file, setFile] = useState<Opened | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try { setAccess(await buyerApi<Access>(`properties/${propertyId}/documents`, { token })); setError(''); }
    catch (e) { if (!(e instanceof ApiError && e.status === 404)) setError(e instanceof Error ? e.message : t('Could not load documents.')); }
  }, [propertyId, token]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    buyerApi<Access>(`properties/${propertyId}/documents`, { token }).then(result => { if (live) setAccess(result); }).catch(() => { /* No documents or offline: the card stays hidden. */ });
    return () => { live = false; };
  }, [propertyId, token]);

  if (!token || !access || access.count === 0) return null;
  const status = access.status;

  async function ask() {
    setBusy(true); setError('');
    try { await buyerApi(`properties/${propertyId}/document-requests`, { method: 'POST', token, body: {} }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not send the request.')); }
    finally { setBusy(false); }
  }
  async function open(id: string) {
    setBusy(true); setError('');
    try { setFile(await buyerApi<Opened>(`documents/${id}/file`, { token })); }
    catch (e) { setError(e instanceof Error ? e.message : t('Could not open the document.')); void load(); }
    finally { setBusy(false); }
  }

  const web = Platform.OS === 'web';
  return <View style={s.card}>
    <View style={s.head}><Ionicons name="shield-checkmark-outline" size={22} color={colors.green} /><Text style={s.title}>{t('Original documents')}</Text></View>
    <Text style={s.body}>{t('The seller has {n} original document(s) on file. Viewing is private: you must ask first, and the viewer blocks screenshots and recording.', { n: access.count })}</Text>
    {web && <Text style={s.body}>{t('Open the iSmart Realty app on your phone to view original documents.')}</Text>}
    {!web && status === 'none' && <Pressable accessibilityRole="button" disabled={busy} onPress={ask} style={s.button}><Text style={s.buttonText}>{t('Ask to view originals')}</Text></Pressable>}
    {!web && status === 'Pending' && <Text style={s.status}>{t('Request sent. Waiting for the seller to approve.')}</Text>}
    {!web && ['Declined', 'Expired', 'Revoked'].includes(status) && <>
      <Text style={s.status}>{status === 'Declined' ? t('The seller declined your request.') : status === 'Expired' ? t('Your access has ended.') : t('The seller ended your access.')}</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={ask} style={s.button}><Text style={s.buttonText}>{t('Ask again')}</Text></Pressable></>}
    {!web && status === 'Approved' && <>
      <Text style={s.status}>{t('Approved until {time}', { time: new Date(access.expiresAt).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) })}</Text>
      {access.documents.map(d => <Pressable key={d.id} accessibilityRole="button" disabled={busy} onPress={() => open(d.id)} style={s.doc}>
        <Ionicons name="document-lock-outline" size={20} color={colors.green} /><Text style={s.docText} numberOfLines={1}>{d.label}</Text><Ionicons name="eye-outline" size={20} color={colors.muted} />
      </Pressable>)}</>}
    {busy && <ActivityIndicator color={colors.green} />}
    {!!error && <Text style={s.error}>{error}</Text>}
    {file && <Viewer file={file} onClose={() => { setFile(null); void load(); }} />}
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10, marginVertical: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink },
  body: { fontSize: 13, lineHeight: 19, color: colors.muted },
  status: { fontSize: 14, fontWeight: '600', color: colors.green },
  button: { minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  doc: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  docText: { flex: 1, color: colors.ink, fontSize: 14 },
  error: { color: colors.danger, fontSize: 13 },
  viewer: { flex: 1, backgroundColor: '#0E0B16' },
  viewerBar: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 44, paddingBottom: 12 },
  viewerTitle: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '600' },
  viewerBody: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  note: { color: '#fff', textAlign: 'center', padding: 24, lineHeight: 22 },
  markLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  markGrid: { position: 'absolute', width: '220%', height: '220%', left: '-60%', top: '-60%', flexDirection: 'row', flexWrap: 'wrap', transform: [{ rotate: '-24deg' }], alignContent: 'space-around' },
  mark: { width: '33%', textAlign: 'center', color: 'rgba(255,255,255,0.28)', fontSize: 13, fontWeight: '700', paddingVertical: 26 },
  viewerFoot: { color: 'rgba(255,255,255,0.6)', fontSize: 11, textAlign: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 26 },
}));
