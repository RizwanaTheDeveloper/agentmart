// iSmart Realty Assistant searches published listings and answers app FAQs using server-side rules, with an optional AI backup on the
// server for messages the rules do not understand.
// It opens full screen on every screen size with a back arrow; the Android back button also closes it.
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { type ComponentRef, type PropsWithChildren, useEffect, useRef, useState } from 'react';
import { BrandMark } from './BrandLogo';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from './AppText';
import { buyerApi } from './api';
import { colors, themed } from './theme';
import { t } from './i18n';
import { getAppPrefs } from './app-preferences';
import { startVoice, voiceAvailable, type VoiceError, type VoiceLang, type VoiceSession } from './voice-input';
import { speakAvailable, startSpeaking, type SpeakSession } from './speak';
import { spokenLang } from '../../shared/spoken-text';

type BotListing = { id: string; title: string; type: string; purpose: string; price: number; area: number; unit: string; city: string; locality: string; bedrooms?: number; photo?: string };
type BotAnswer = { reply: string; listings: BotListing[]; total: number; suggestions: string[]; query?: Record<string, unknown>; ai?: boolean };
type Message = { id: number; from: 'user' | 'bot'; text: string; ai?: boolean; listings?: BotListing[] };

const welcome = "Hi! I'm the iSmart Realty Assistant. Tell me what you're looking for, like \"2 BHK flat in Guntur under 60 lakhs\", or ask how something in the app works.";
const starters = ['2 BHK flats under 60 lakhs', 'Plots for sale', 'How do I contact a seller?', 'How do I check the EC?'];

// The mic listens in the app's language until another one is picked with the small button beside it.
const voiceLangs: { value: VoiceLang; short: string; name: string }[] = [{ value: 'en', short: 'EN', name: 'English' }, { value: 'te', short: 'తె', name: 'తెలుగు' }, { value: 'hi', short: 'हि', name: 'हिन्दी' }];
const voiceErrors: Record<VoiceError, string> = {
  permission: 'Allow microphone access in your settings to ask by voice.',
  'no-speech': "I didn't hear anything. Please try again.",
  network: 'Voice typing needs an internet connection.',
  language: 'This device cannot recognise speech in this language.',
  failed: 'Voice typing is not working right now. Please type your question.',
};

function money(value: number) {
  if (value >= 1e7) return `₹${+(value / 1e7).toFixed(2)} Cr`;
  if (value >= 1e5) return `₹${+(value / 1e5).toFixed(2)} L`;
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export default function AssistantChat({ children, bottomOffset = 16, hideButton = false }: PropsWithChildren<{ bottomOffset?: number; hideButton?: boolean }>) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => [{ id: 0, from: 'bot', text: t(welcome) }]);
  const [suggestions, setSuggestions] = useState(() => starters.map(x => t(x)));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const context = useRef<Record<string, unknown> | undefined>(undefined);
  const nextId = useRef(1);
  const voice = useRef<VoiceSession | null>(null);
  const [canSpeak] = useState(voiceAvailable);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  // The message being read aloud.
  const speaker = useRef<SpeakSession | null>(null);
  const [canReadAloud] = useState(speakAvailable);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [pickedLang, setPickedLang] = useState<VoiceLang | null>(null);
  const voiceLang = voiceLangs.find(x => x.value === (pickedLang ?? getAppPrefs().language)) ?? voiceLangs[0];
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Android draws edge to edge inside this full-screen window, so the keyboard can cover the typing box. When it opens, find where the
  // box is and lift the chat by however much of it is hidden, so what you type stays visible (the same approach as the Chats screen).
  const { height: windowHeight } = useWindowDimensions();
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android' || !open) return;
    const show = Keyboard.addListener('keyboardDidShow', event => {
      const keyboardTop = windowHeight - event.endCoordinates.height;
      setTimeout(() => (TextInput as any).State?.currentlyFocusedInput?.()?.measureInWindow?.((_x: number, y: number, _w: number, h: number) => {
        const hidden = Math.round(y + h + 12 - keyboardTop);
        setLift(current => Math.max(0, current + hidden));
        setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
      }), 120);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setLift(0));
    return () => { show.remove(); hide.remove(); setLift(0); };
  }, [open, windowHeight]);

  useEffect(() => { if (open) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50); }, [messages, open]);

  // Closing the assistant, or leaving this screen, turns the microphone and the voice off.
  useEffect(() => { if (open) return () => { speaker.current?.cancel(); speaker.current = null; setSpeakingId(null); voice.current?.cancel(); voice.current = null; setListening(false); setVoiceNote(''); }; }, [open]);

  function cancelVoice() { voice.current?.cancel(); voice.current = null; setListening(false); setVoiceNote(''); }

  function stopSpeaking() { speaker.current?.cancel(); speaker.current = null; setSpeakingId(null); }

  function toggleSpeaker(m: Message) {
    const playing = speakingId === m.id;
    stopSpeaking(); cancelVoice();
    if (playing) return;
    setSpeakingId(m.id);
    speaker.current = startSpeaking(m.text, error => {
      speaker.current = null; setSpeakingId(null);
      if (error === 'no-voice') setVoiceNote(t('This device has no {language} voice.', { language: voiceLangs.find(x => x.value === spokenLang(m.text))!.name }));
      else if (error) setVoiceNote(t('This message could not be read aloud.'));
    });
  }

  // The words appear in the typing box so they can be checked and corrected before sending.
  function toggleVoice() {
    if (listening) { voice.current?.stop(); return; }
    stopSpeaking();
    const before = draft.trim();
    setVoiceNote('');
    setListening(true);
    voice.current = startVoice(voiceLang.value, {
      onText: text => setDraft(`${before ? `${before} ` : ''}${text}`.slice(0, 500)),
      onEnd: error => { voice.current = null; setListening(false); setVoiceNote(error ? t(voiceErrors[error]) : ''); },
    });
  }

  async function send(text: string) {
    const message = text.trim().slice(0, 500);
    if (!message || busy) return;
    cancelVoice(); stopSpeaking();
    setDraft('');
    setMessages(list => [...list, { id: nextId.current++, from: 'user', text: message }]);
    setBusy(true);
    // The last few messages let the AI backup follow the conversation. The welcome is left out.
    const history = messages.filter(m => m.id).slice(-6).map(m => ({ from: m.from, text: m.text }));
    try {
      const answer = await buyerApi<BotAnswer>('chat', { method: 'POST', body: { message, role: 'buyer', lang: getAppPrefs().language, context: context.current, history } });
      context.current = answer.query;
      setMessages(list => [...list, { id: nextId.current++, from: 'bot', text: answer.reply, ai: answer.ai, listings: answer.listings }]);
      setSuggestions(answer.suggestions?.length ? answer.suggestions : starters.map(x => t(x)));
    } catch (error) {
      setMessages(list => [...list, { id: nextId.current++, from: 'bot', text: error instanceof Error ? error.message : 'Something went wrong. Please try again.' }]);
    } finally { setBusy(false); }
  }

  function openListing(id: string) {
    // The full-screen assistant would cover the property page, so close it first. The conversation is kept.
    setOpen(false);
    router.push({ pathname: '/property/[id]', params: { id } });
  }

  return <View style={s.workspace}>
    <View style={s.content}>{children}
    {!open && !hideButton && <Pressable accessibilityRole="button" accessibilityLabel={t('Open iSmart Realty Assistant')} onPress={() => setOpen(true)} style={({ pressed }) => [s.fab, { bottom: bottomOffset }, pressed && { opacity: 0.85 }]}>
      <MaterialCommunityIcons name="creation" size={28} color="white" />
    </Pressable>}
    </View>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[s.panel, { flex: 1 }]}>{chat()}</SafeAreaView>
    </Modal>
  </View>;

  function chat() {
    const Root: any = Platform.OS === 'ios' ? KeyboardAvoidingView : View;
    return <Root style={[{ flex: 1 }, Platform.OS === 'android' && { paddingBottom: lift }]} {...(Platform.OS === 'ios' ? { behavior: 'padding' } : {})}>
            <View style={s.header}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} onPress={() => setOpen(false)}><Ionicons name="arrow-back" size={24} color={colors.green} /></Pressable>
              <View style={s.avatar}><BrandMark size={40} /></View>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={s.title}>{t('iSmart Realty Assistant')}</Text>
                <Text style={s.subtitle}>{t('Find properties and get help')}</Text>
              </View>
            </View>
            <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={s.messages} keyboardShouldPersistTaps="handled">
              {messages.map(m => <View key={m.id} style={{ alignItems: m.from === 'user' ? 'flex-end' : 'flex-start', gap: 8 }}>
                <View style={[s.bubbleRow, m.from === 'user' && { justifyContent: 'flex-end' }]}>
                  <View style={[s.bubble, { flexShrink: 1 }, m.from === 'user' ? s.userBubble : s.botBubble]}><Text style={m.from === 'user' ? s.userText : s.botText}>{m.text}</Text></View>
                  {m.from === 'bot' && canReadAloud && <Pressable accessibilityRole="button" accessibilityLabel={t(speakingId === m.id ? 'Stop reading' : 'Read aloud')} accessibilityState={{ selected: speakingId === m.id }} hitSlop={6} onPress={() => toggleSpeaker(m)} style={({ pressed }) => [s.speaker, speakingId === m.id && s.speakerOn, pressed && { opacity: 0.7 }]}><Ionicons name={speakingId === m.id ? 'stop' : 'volume-high'} size={18} color={speakingId === m.id ? 'white' : colors.green} /></Pressable>}
                </View>
                {m.ai && <Text style={s.aiNote}>{t('AI answer. It can be wrong, so check important details.')}</Text>}
                {m.listings?.map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.title}, ${money(p.price)}`} onPress={() => openListing(p.id)} style={({ pressed }) => [s.card, pressed && { opacity: 0.8 }]}>
                  {p.photo ? <Image source={{ uri: p.photo }} style={s.photo} /> : <View style={[s.photo, s.noPhoto]}><Ionicons name="home-outline" size={22} color={colors.green} /></View>}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text numberOfLines={1} style={s.cardTitle}>{p.title}</Text>
                    <Text numberOfLines={1} style={s.cardMeta}>{[p.bedrooms ? `${p.bedrooms} BHK` : '', p.type, `${p.area} ${p.unit}`].filter(Boolean).join(' · ')}</Text>
                    <Text numberOfLines={1} style={s.cardMeta}>{[p.locality, p.city].filter(Boolean).join(', ')}</Text>
                  </View>
                  <Text style={s.price}>{money(p.price)}{p.purpose === 'Rent' ? t('/mo') : ''}</Text>
                </Pressable>)}
              </View>)}
              {busy && <View style={[s.bubble, s.botBubble, { alignSelf: 'flex-start' }]}><ActivityIndicator size="small" color={colors.green} /></View>}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
              {suggestions.map(x => <Pressable key={x} accessibilityRole="button" disabled={busy} onPress={() => void send(x)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}><Text style={s.chipText}>{x}</Text></Pressable>)}
            </ScrollView>
            {!!voiceNote && <Text accessibilityRole="alert" style={s.voiceNote}>{voiceNote}</Text>}
            <View style={s.inputRow}>
              <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={() => void send(draft)} editable={!listening} placeholder={t(listening ? 'Listening…' : 'Ask about properties or the app')} placeholderTextColor={colors.muted} accessibilityLabel={t('Message to the assistant')} maxLength={500} returnKeyType="send" submitBehavior="submit" style={s.input} />
              {canSpeak && <>
                <Pressable accessibilityRole="button" accessibilityLabel={`${t('Voice language')}: ${voiceLang.name}`} disabled={listening} hitSlop={6} onPress={() => { setVoiceNote(''); setPickedLang(voiceLangs[(voiceLangs.indexOf(voiceLang) + 1) % voiceLangs.length].value); }} style={[s.voiceLang, listening && { opacity: 0.5 }]}><Text style={s.voiceLangText}>{voiceLang.short}</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t(listening ? 'Stop listening' : 'Ask by voice')} accessibilityState={{ selected: listening }} disabled={busy} onPress={toggleVoice} style={[s.mic, listening && s.micOn, busy && { opacity: 0.5 }]}><Ionicons name={listening ? 'stop' : 'mic'} size={22} color={listening ? 'white' : colors.green} /></Pressable>
              </>}
              <Pressable accessibilityRole="button" accessibilityLabel={t('Send message')} disabled={!draft.trim() || busy} onPress={() => void send(draft)} style={[s.send, (!draft.trim() || busy) && { opacity: 0.5 }]}><Ionicons name="send" size={20} color="white" /></Pressable>
            </View>
          </Root>;
  }
}

const s = themed(() => StyleSheet.create({
  fab: { position: 'absolute', right: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6, zIndex: 50 },
  workspace: { flex: 1, minHeight: 0, minWidth: 0 },
  content: { flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' },
  panel: { backgroundColor: colors.background, borderColor: colors.line, minHeight: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  avatar: { width: 40, height: 40, borderRadius: 12, overflow: 'hidden' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 12, color: colors.muted },
  messages: { padding: 14, gap: 12 },
  bubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  bubbleRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8 },
  speaker: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  speakerOn: { backgroundColor: colors.green },
  botBubble: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  userBubble: { backgroundColor: colors.green, borderBottomRightRadius: 4 },
  botText: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  userText: { color: 'white', fontSize: 15, lineHeight: 21 },
  card: { width: '92%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  photo: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.soft },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  cardMeta: { fontSize: 12, color: colors.muted },
  price: { fontSize: 14, fontWeight: '700', color: colors.green },
  chips: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.line },
  chipText: { fontSize: 13, color: colors.green, fontWeight: '600' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  aiNote: { maxWidth: '85%', marginTop: -4, fontSize: 11, color: colors.muted },
  voiceNote: { paddingHorizontal: 14, paddingVertical: 6, fontSize: 13, color: colors.muted },
  voiceLang: { minWidth: 34, height: 34, paddingHorizontal: 6, borderRadius: 17, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  voiceLangText: { fontSize: 13, fontWeight: '700', color: colors.green },
  mic: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: '#C62828' },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.sage, color: colors.ink, fontSize: 15 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
}));
