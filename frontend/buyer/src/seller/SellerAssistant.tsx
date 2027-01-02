// Airaa, the iSmart Realty assistant, inside the native Seller Studio. It talks to the seller server directly with the seller's token:
// the chat answers and listing cards come from /api/buyer/chat, voice typing from /api/buyer/transcribe, and the coin balance from
// /api/buyer/seller/coins. Reading aloud and voice typing use the phone's own speech helpers shared with the buyer app.
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { File } from 'expo-file-system';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import CoinConfirm from '../CoinConfirm';
import { getAppPrefs } from '../app-preferences';
import { speakAvailable, startSpeaking, type SpeakSession } from '../speak';
import { startVoice, voiceAvailable, type VoiceSession } from '../voice-input';
import { colors, gradients, themed } from '../theme';
import { spokenLang } from '../../../shared/spoken-text';
import { SellerApiError, sellerApi } from '../api';
import type { SellerWorkspace } from './workspace';
import { ui, voiceLangs, type Lang } from './assistant/copy';
import ListingCard, { type BotListing } from './assistant/ListingCard';

type BotAnswer = { reply: string; listings: BotListing[]; total: number; query?: Record<string, unknown>; ai?: boolean };
type Message = { id: number; from: 'user' | 'bot'; text: string; ai?: boolean; listings?: BotListing[] };
type CoinState = { balance: number; cost: number; freeReplies: number };
const loadCoins = (token: string) => sellerApi<CoinState>('buyer/seller/coins', { token });

// Airaa's text follows the app's language; Telugu and Hindi are answered in their own script, anything else in English.
function appLang(): Lang {
  const language = getAppPrefs().language;
  return language === 'te' || language === 'hi' ? language : 'en';
}
// The web's starter icons, in order: a building, a megaphone, rupees and a document.
const starterIcons = ['business-outline', 'megaphone-outline', 'cash-outline', 'document-text-outline'] as const;
const welcomeOnly = (): Message[] => [{ id: 0, from: 'bot', text: '' }];
const recordingOptions: RecordingOptions = Platform.OS === 'android'
  ? { ...RecordingPresets.HIGH_QUALITY, android: { ...RecordingPresets.HIGH_QUALITY.android, extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' } }
  : RecordingPresets.HIGH_QUALITY;

export default function SellerAssistant({ token, workspace, onOpenProperty }: { token: string; workspace: SellerWorkspace; onOpenProperty?: (propertyId: string) => void }) {
  const lang = appLang(), copy = ui[lang];
  const [messages, setMessages] = useState<Message[]>(welcomeOnly);
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [paidQuestion, setPaidQuestion] = useState<{ message: string; text: string } | null>(null);
  const [coins, setCoins] = useState<CoinState | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  // Like the web: a round Airaa button floats over the page, and opening it shows the chat full screen.
  const [open, setOpen] = useState(false);
  // A note under the box: a voice or speech problem, or a message that could not be read aloud.
  const [note, setNote] = useState('');
  const [pickedLang, setPickedLang] = useState<Lang | null>(null);
  const voiceLang = voiceLangs.find(x => x.value === (pickedLang ?? lang)) ?? voiceLangs[0];
  const [listening, setListening] = useState(false), [recording, setRecording] = useState(false), [transcribing, setTranscribing] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [canSpeak] = useState(voiceAvailable), [canReadAloud] = useState(speakAvailable);
  const context = useRef<Record<string, unknown> | undefined>(undefined);
  const nextId = useRef(1);
  const voice = useRef<VoiceSession | null>(null), speaker = useRef<SpeakSession | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const recorder = useAudioRecorder(recordingOptions);

  // The conversation is kept on this device for each seller account, so it is still there after the app restarts. Only the latest messages are kept.
  const sellerId = workspace.user.userId;
  const historyKey = `agentmart-seller-aira-v1:${sellerId || 'guest'}`;
  const [restored, setRestored] = useState<string | null>(null);
  const ownIds = useMemo(() => new Set(workspace.records.filter(r => r.kind === 'property').map(r => String(r.id))), [workspace.records]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(historyKey).then(raw => {
      if (!active) return;
      const saved = raw ? JSON.parse(raw) : null;
      const list: Message[] = Array.isArray(saved?.messages)
        ? saved.messages.filter((m: Message) => m && Number.isInteger(m.id) && (m.from === 'user' || m.from === 'bot') && typeof m.text === 'string')
        : [];
      if (list.length) {
        setMessages(list);
        nextId.current = Math.max(...list.map(m => m.id)) + 1;
        context.current = saved.context && typeof saved.context === 'object' ? saved.context : undefined;
        setSuggestions(Array.isArray(saved.suggestions) && saved.suggestions.every((x: unknown) => typeof x === 'string') ? saved.suggestions.slice(0, 6) : null);
      } else {
        setMessages(welcomeOnly()); setSuggestions(null); nextId.current = 1; context.current = undefined;
      }
    }).catch(() => { if (active) { setMessages(welcomeOnly()); setSuggestions(null); nextId.current = 1; context.current = undefined; } })
      .finally(() => { if (active) setRestored(historyKey); });
    return () => { active = false; };
  }, [historyKey]);

  useEffect(() => {
    if (restored !== historyKey) return; // Wait for this account's history, so another account's chat is never overwritten.
    void AsyncStorage.setItem(historyKey, JSON.stringify({ messages: messages.slice(-100), context: context.current, suggestions })).catch(() => undefined);
  }, [messages, suggestions, restored, historyKey]);

  useEffect(() => { if (!confirmClear) return; const timer = setTimeout(() => setConfirmClear(false), 4000); return () => clearTimeout(timer); }, [confirmClear]);

  // Leaving the screen, or closing the chat, turns off the microphone and the voice.
  useEffect(() => () => { speaker.current?.cancel(); voice.current?.cancel(); }, []);
  useEffect(() => { if (!open) { speaker.current?.cancel(); speaker.current = null; voice.current?.cancel(); voice.current = null; setSpeakingId(null); setListening(false); setNote(''); } }, [open]);

  // The balance and the cost of a reply. It is shown only when the server answers.
  useEffect(() => { if (token) void loadCoins(token).then(setCoins, () => undefined); }, [token]);

  function stopSpeaking() { speaker.current?.cancel(); speaker.current = null; setSpeakingId(null); }
  function cancelVoice() { voice.current?.cancel(); voice.current = null; setListening(false); }

  function toggleSpeaker(m: Message) {
    const playing = speakingId === m.id;
    stopSpeaking(); cancelVoice(); setNote('');
    if (playing) return;
    setSpeakingId(m.id);
    speaker.current = startSpeaking(m.text || copy.welcome, error => {
      speaker.current = null; setSpeakingId(null);
      if (error === 'no-voice') setNote(copy.speaker.noVoice.replace('{language}', voiceLangs.find(x => x.value === spokenLang(m.text || copy.welcome))!.name));
      else if (error) setNote(copy.speaker.failed);
    });
  }

  // The words appear in the typing box so they can be checked and corrected before sending.
  function toggleVoice() {
    if (listening) { voice.current?.stop(); return; }
    stopSpeaking();
    const before = draft.trim();
    setNote(''); setListening(true);
    voice.current = startVoice(voiceLang.value, {
      onText: text => setDraft(`${before ? `${before} ` : ''}${text}`.slice(0, 500)),
      onEnd: error => { voice.current = null; setListening(false); setNote(error ? copy.voice.errors[error] : ''); },
    });
  }

  // Phones without built-in speech recognition (Expo Go) record a short clip instead; the server turns it into text for the box.
  async function toggleRecording() {
    if (transcribing) return;
    if (!recording) {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) { setNote(copy.voice.errors.permission); return; }
      stopSpeaking(); setNote('');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      return;
    }
    setRecording(false); setTranscribing(true);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!recorder.uri) throw Error(copy.voice.errors['no-speech']);
      const audio = await new File(recorder.uri).base64();
      const result = await sellerApi<{ text: string }>('buyer/transcribe', { token, method: 'POST', body: { audio, mime: Platform.OS === 'android' ? 'audio/aac' : 'audio/mp4', lang: voiceLang.value } });
      const heard = result.text.trim();
      if (!heard) setNote(copy.voice.errors['no-speech']);
      else setDraft(before => (before.trim() ? `${before.trim()} ` : '') + heard);
    } catch (error) {
      setNote(error instanceof Error ? error.message : copy.offline);
    } finally { setTranscribing(false); }
  }

  function clearChat() {
    if (!confirmClear) { setConfirmClear(true); return; }
    // The conversation is saved on the server as deleted, and it is removed from this device either way.
    void sellerApi('buyer/chat/delete', { token, method: 'POST', body: { role: 'seller', messages: messages.map(m => ({ from: m.from, text: m.text })) } }).catch(() => undefined);
    setConfirmClear(false); stopSpeaking(); cancelVoice(); setNote('');
    setMessages(welcomeOnly()); setSuggestions(null); nextId.current = 1; context.current = undefined;
  }

  async function send(text: string) {
    const message = text.trim().slice(0, 500);
    if (!message || busy) return;
    stopSpeaking(); cancelVoice(); setNote('');
    setDraft('');
    setMessages(list => [...list, { id: nextId.current++, from: 'user', text: message }]);
    return ask(message);
  }

  // Every question goes to Gemini, which writes the reply and, for a property search, the filters. The server answers 428 before a
  // reply that costs coins; the question is then sent again with payWith once the seller agrees.
  async function ask(message: string, paid = false) {
    setBusy(true);
    const history = messages.filter(m => m.id).slice(-6).map(m => ({ from: m.from, text: m.text }));
    try {
      const answer = await sellerApi<BotAnswer>('buyer/chat', {
        token, method: 'POST',
        body: { message, role: 'seller', lang: voiceLang.value, context: context.current, history, payWith: paid },
      });
      context.current = answer.query;
      setMessages(list => [...list, { id: nextId.current++, from: 'bot', text: answer.reply, ai: answer.ai, listings: answer.listings }]);
      void loadCoins(token).then(setCoins, () => undefined);
    } catch (error) {
      if (error instanceof SellerApiError && error.status === 428) { setPaidQuestion({ message, text: error.message }); return; }
      const text = error instanceof SellerApiError && error.status !== 0 ? error.message : copy.offline;
      setMessages(list => [...list, { id: nextId.current++, from: 'bot', text }]);
    } finally { setBusy(false); }
  }

  const fresh = messages.length === 1 && !busy;
  const starters = suggestions ?? copy.starters;
  const Root = Platform.OS === 'web' ? View : KeyboardAvoidingView as typeof View;
  return <>
    {!open && <Pressable accessibilityRole="button" accessibilityLabel={copy.open} onPress={() => setOpen(true)} style={({ pressed }) => [s.fab, pressed && { opacity: 0.85 }]}>
      <MaterialCommunityIcons name="robot-outline" size={30} color="white" />
      <Text style={s.fabName}>Airaa</Text>
    </Pressable>}
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
    <SafeAreaView style={s.flex} edges={['top', 'left', 'right', 'bottom']}>
    <Root style={s.screen} {...(Platform.OS === 'web' ? {} : { behavior: 'padding' as const })}>
    <CoinConfirm message={paidQuestion?.text ?? null} onCancel={() => setPaidQuestion(null)} onConfirm={() => { const q = paidQuestion; setPaidQuestion(null); if (q) void ask(q.message, true); }} />
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.back} onPress={() => setOpen(false)} hitSlop={6} style={s.iconButton}>
        <Ionicons name="arrow-back" size={22} color={colors.ink} />
      </Pressable>
      <View style={s.avatar}><MaterialCommunityIcons name="robot-outline" size={28} color={colors.green} /></View>
      <View style={s.headerText}>
        <Text accessibilityRole="header" style={s.title}>{copy.title}</Text>
        <Text style={s.subtitle}>iSmart Realty assistant</Text>
      </View>
      {messages.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={confirmClear ? copy.confirmClear : copy.clear} disabled={busy} hitSlop={6} onPress={clearChat} style={({ pressed }) => [confirmClear ? s.clearConfirm : s.iconButton, (pressed || busy) && { opacity: 0.7 }]}>
        {confirmClear ? <Text style={s.clearText}>{copy.confirmClear}</Text> : <Ionicons name="trash-outline" size={20} color={colors.green} />}
      </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={`${copy.voice.language}: ${voiceLang.name}`} disabled={listening} hitSlop={6} onPress={() => { setNote(''); setPickedLang(voiceLangs[(voiceLangs.indexOf(voiceLang) + 1) % voiceLangs.length].value); }} style={[s.langButton, listening && { opacity: 0.5 }]}>
        <Text style={s.langText}>{voiceLang.short}</Text>
      </Pressable>
    </View>
    {coins && <Text style={s.balance}>{`${copy.balance}: ${coins.balance} ${copy.coins}. ${copy.spendHint.replace('{cost}', String(coins.cost))}`}</Text>}

    <ScrollView ref={scroll} style={s.flex} contentContainerStyle={s.messages} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
      {messages.map(m => <View key={m.id} style={[s.row, m.from === 'user' && s.rowUser]}>
        <View style={[s.line, m.from === 'user' && s.lineUser]}>
          {m.from === 'bot' && <View style={s.botIcon}><MaterialCommunityIcons name="robot-outline" size={20} color="white" /></View>}
          <View style={[s.bubble, m.from === 'user' ? s.userBubble : s.botBubble]}>
            <Text selectable style={m.from === 'user' ? s.userText : s.botText}>{m.id === 0 ? copy.welcome : m.text}</Text>
          </View>
          {m.from === 'bot' && m.id !== 0 && canReadAloud && <Pressable accessibilityRole="button" accessibilityLabel={speakingId === m.id ? copy.speaker.stop : copy.speaker.read} accessibilityState={{ selected: speakingId === m.id }} hitSlop={6} onPress={() => toggleSpeaker(m)} style={[s.speaker, speakingId === m.id && s.speakerOn]}>
            <Ionicons name={speakingId === m.id ? 'stop' : 'volume-high'} size={18} color={speakingId === m.id ? 'white' : colors.green} />
          </Pressable>}
        </View>
        {m.ai && <Text style={s.aiNote}>{copy.aiNote}</Text>}
        {m.listings?.map(p => {
          const own = ownIds.has(String(p.id));
          return <ListingCard key={p.id} listing={p} lang={lang} own={own} onOpen={own && onOpenProperty ? () => onOpenProperty(p.id) : undefined} />;
        })}
      </View>)}
      {busy && <View style={s.line}><View style={s.botIcon}><MaterialCommunityIcons name="robot-outline" size={20} color="white" /></View><View style={[s.bubble, s.botBubble]}><ActivityIndicator size="small" color={colors.green} accessibilityLabel={copy.typing} /></View></View>}
    </ScrollView>

    {fresh && <View style={s.tryDock}>
      <Text style={s.tryTitle}>{copy.tryAsking}</Text>
      <View style={s.starters}>{starters.map((x, i) => <Pressable key={x} accessibilityRole="button" onPress={() => void send(x)} style={({ pressed }) => [s.starter, pressed && { opacity: 0.7 }]}>
        <View style={s.starterIcon}><Ionicons name={starterIcons[i % starterIcons.length]} size={15} color={colors.green} /></View>
        <Text style={s.starterText}>{x}</Text>
      </Pressable>)}</View>
    </View>}
    {!fresh && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled" style={s.chipsBar}>
      {starters.map(x => <Pressable key={x} accessibilityRole="button" disabled={busy} onPress={() => void send(x)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}><Text style={s.chipText}>{x}</Text></Pressable>)}
    </ScrollView>}
    {!!note && <Text accessibilityRole="alert" style={s.note}>{note}</Text>}

    <View style={s.inputBar}><View style={s.inputRow}>
      <TextInput value={draft} onChangeText={setDraft} maxLength={500} editable={!listening} placeholder={listening ? copy.voice.listening : copy.placeholder} placeholderTextColor={colors.muted} accessibilityLabel={copy.message} style={s.input} />
      {canSpeak
        ? <Pressable accessibilityRole="button" accessibilityLabel={listening ? copy.voice.stop : copy.voice.speak} accessibilityState={{ selected: listening }} disabled={busy} onPress={toggleVoice} style={[s.mic, listening && s.micOn]}>
          <Ionicons name={listening ? 'stop' : 'mic-outline'} size={20} color={listening ? 'white' : colors.green} />
        </Pressable>
        : <Pressable accessibilityRole="button" accessibilityLabel={recording ? copy.voice.stop : copy.voice.speak} accessibilityState={{ selected: recording }} disabled={busy || transcribing} onPress={() => void toggleRecording()} style={[s.mic, recording && s.micOn]}>
          {transcribing ? <ActivityIndicator size="small" color={colors.green} /> : <Ionicons name={recording ? 'stop' : 'mic-outline'} size={20} color={recording ? 'white' : colors.green} />}
        </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={copy.send} disabled={!draft.trim() || busy} onPress={() => void send(draft)} style={[s.send, (!draft.trim() || busy) && { opacity: 0.6 }]}>
        <Ionicons name="send" size={20} color="white" />
      </Pressable>
    </View></View>
    </Root>
    </SafeAreaView>
    </Modal>
  </>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  flex: { flex: 1, minHeight: 0 },
  // The round Airaa button, above the phone menu, like the web's chat button.
  fab: { position: 'absolute', right: 16, bottom: 96, zIndex: 60, width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary, boxShadow: '0 14px 26px -12px rgba(214,58,189,0.8)' },
  fabName: { color: 'white', fontSize: 11, fontWeight: '800', marginTop: 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  headerText: { flex: 1 },
  title: { fontSize: 20, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 14, color: colors.muted },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  clearConfirm: { height: 40, paddingHorizontal: 12, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C62828' },
  clearText: { fontSize: 14, fontWeight: '700', color: 'white' },
  langButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  langText: { fontSize: 13, fontWeight: '700', color: colors.green },
  balance: { paddingHorizontal: 14, paddingVertical: 6, fontSize: 12, color: colors.muted, backgroundColor: colors.surface },
  messages: { paddingHorizontal: 14, paddingVertical: 18, gap: 14 },
  row: { alignItems: 'flex-start', gap: 8 },
  rowUser: { alignItems: 'flex-end' },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '92%' },
  lineUser: { alignSelf: 'flex-end' },
  botIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary },
  bubble: { maxWidth: '85%', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, flexShrink: 1 },
  botBubble: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  userBubble: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderBottomRightRadius: 4 },
  botText: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  userText: { color: 'white', fontSize: 16, lineHeight: 24 },
  speaker: { alignSelf: 'flex-end', width: 36, height: 36, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  speakerOn: { backgroundColor: colors.green },
  aiNote: { marginLeft: 42, fontSize: 12, color: colors.muted },
  tryDock: { gap: 10, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.background },
  tryTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  starter: { flexGrow: 1, flexBasis: '46%', minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.gold },
  starterIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  starterText: { flex: 1, fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.ink },
  chipsBar: { flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.green },
  chipText: { fontSize: 14, color: colors.green, fontWeight: '700' },
  note: { paddingHorizontal: 14, paddingVertical: 6, fontSize: 14, color: colors.ink },
  inputBar: { borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background, color: colors.ink, fontSize: 16 },
  mic: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  micOn: { backgroundColor: '#C62828' },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, backgroundImage: gradients.primary },
}));
