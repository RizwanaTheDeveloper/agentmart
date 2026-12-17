// Aira, the iSmart Realty assistant, searches published listings and answers app FAQs using server-side rules, with an optional AI backup on the
// server for messages the rules do not understand.
// It opens full screen on every screen size with a back arrow; the Android back button also closes it.
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { type ComponentRef, type PropsWithChildren, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from './AppText';
import { buyerApi } from './api';
import { gradients } from './palette';
import { colors, themed } from './theme';
import { t } from './i18n';
import { getAppPrefs } from './app-preferences';
import { startVoice, voiceAvailable, type VoiceError, type VoiceLang, type VoiceSession } from './voice-input';
import { speakAvailable, startSpeaking, type SpeakSession } from './speak';
import { spokenLang } from '../../shared/spoken-text';

type BotListing = { id: string; title: string; type: string; purpose: string; price: number; area: number; unit: string; city: string; locality: string; bedrooms?: number; photo?: string };
type BotAnswer = { reply: string; listings: BotListing[]; total: number; suggestions: string[]; query?: Record<string, unknown>; ai?: boolean };
type Message = { id: number; from: 'user' | 'bot'; text: string; ai?: boolean; listings?: BotListing[] };

const welcome = "Hi! I'm Aira, your iSmart Realty assistant. Tell me what you're looking for, like \"2 BHK flat in Guntur under 60 lakhs\", or ask how something in the app works.";
const starters = ['2 BHK flats under 60 lakhs', 'Plots for sale', 'How do I contact a seller?', 'How do I check the EC?'];
const starterIcons = ['home-outline', 'map-outline', 'chatbubbles-outline', 'document-text-outline'] as const;
// White text stays readable on this purple in both the light and the dark theme.
const brand = '#6534DC';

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
    {!open && !hideButton && <Pressable accessibilityRole="button" accessibilityLabel={t('Open Aira')} onPress={() => setOpen(true)} style={({ pressed }) => [s.fab, { bottom: bottomOffset }, pressed && { opacity: 0.85 }]}>
      <MaterialCommunityIcons name="robot-outline" size={40} color="white" />
    </Pressable>}
    </View>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: brand }}><SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.surface }}><View style={[s.panel, { flex: 1 }]}>{chat()}</View></SafeAreaView></SafeAreaView>
    </Modal>
  </View>;

  function chat() {
    const Root: any = Platform.OS === 'ios' ? KeyboardAvoidingView : View;
    // Before the first question the suggestions fill the empty page as large buttons; afterwards they are small ones above the typing box.
    const fresh = messages.length === 1 && !busy;
    return <Root style={[{ flex: 1 }, Platform.OS === 'android' && { paddingBottom: lift }]} {...(Platform.OS === 'ios' ? { behavior: 'padding' } : {})}>
            <View style={s.header}><View style={[s.column, s.headerRow]}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={6} onPress={() => setOpen(false)} style={({ pressed }) => [s.back, pressed && { opacity: 0.7 }]}><Ionicons name="arrow-back" size={22} color="white" /></Pressable>
              <View style={s.avatar}><MaterialCommunityIcons name="robot-outline" size={28} color={brand} /></View>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={s.title}>{t('Aira')}</Text>
                <Text style={s.subtitle}>{t('Find properties and get help')}</Text>
              </View>
              {canSpeak && <Pressable accessibilityRole="button" accessibilityLabel={`${t('Voice language')}: ${voiceLang.name}`} disabled={listening} hitSlop={6} onPress={() => { setVoiceNote(''); setPickedLang(voiceLangs[(voiceLangs.indexOf(voiceLang) + 1) % voiceLangs.length].value); }} style={[s.voiceLang, listening && { opacity: 0.5 }]}><Text style={s.voiceLangText}>{voiceLang.short}</Text></Pressable>}
            </View></View>
            <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[s.column, s.messages]} keyboardShouldPersistTaps="handled">
              {messages.map(m => <View key={m.id} style={{ alignItems: m.from === 'user' ? 'flex-end' : 'flex-start', gap: 8 }}>
                <View style={[s.bubbleRow, m.from === 'user' && { justifyContent: 'flex-end' }]}>
                  {m.from === 'bot' && <View style={s.botIcon}><MaterialCommunityIcons name="robot-outline" size={20} color="white" /></View>}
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
              {busy && <View style={s.bubbleRow}><View style={s.botIcon}><MaterialCommunityIcons name="robot-outline" size={20} color="white" /></View><View style={[s.bubble, s.botBubble]}><ActivityIndicator size="small" color={colors.green} /></View></View>}
              {fresh && <View style={{ gap: 10, marginTop: 8 }}>
                <Text style={s.tryTitle}>{t('Try asking')}</Text>
                <View style={s.starters}>{suggestions.map((x, i) => <Pressable key={x} accessibilityRole="button" onPress={() => void send(x)} style={({ pressed }) => [s.starter, pressed && { opacity: 0.7 }]}>
                  <View style={s.starterIcon}><Ionicons name={starterIcons[i % starterIcons.length]} size={20} color={colors.green} /></View>
                  <Text style={s.starterText}>{x}</Text>
                </Pressable>)}</View>
              </View>}
            </ScrollView>
            {!fresh && suggestions.length > 0 && <View style={s.column}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
              {suggestions.map(x => <Pressable key={x} accessibilityRole="button" disabled={busy} onPress={() => void send(x)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}><Text style={s.chipText}>{x}</Text></Pressable>)}
            </ScrollView></View>}
            {!!voiceNote && <Text accessibilityRole="alert" style={[s.column, s.voiceNote]}>{voiceNote}</Text>}
            <View style={s.inputBar}><View style={[s.column, s.inputRow]}>
              <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={() => void send(draft)} editable={!listening} placeholder={t(listening ? 'Listening…' : 'Ask about properties or the app')} placeholderTextColor={colors.ink + 'C7'} accessibilityLabel={t('Message to Aira')} maxLength={500} returnKeyType="send" submitBehavior="submit" style={s.input} />
              {canSpeak && <Pressable accessibilityRole="button" accessibilityLabel={t(listening ? 'Stop listening' : 'Ask by voice')} accessibilityState={{ selected: listening }} disabled={busy} onPress={toggleVoice} style={[s.mic, listening && s.micOn, busy && { opacity: 0.5 }]}><Ionicons name={listening ? 'stop' : 'mic'} size={22} color={listening ? 'white' : colors.green} /></Pressable>}
              {/* With a mic, Send appears once something is typed, which leaves room for the whole hint on phones. */}
              {(!canSpeak || !!draft.trim()) && <Pressable accessibilityRole="button" accessibilityLabel={t('Send message')} disabled={!draft.trim() || busy} onPress={() => void send(draft)} style={[s.send, (!draft.trim() || busy) && { opacity: 0.6 }]}><Ionicons name="send" size={20} color="white" /></Pressable>}
            </View></View>
          </Root>;
  }
}

const s = themed(() => StyleSheet.create({
  fab: { position: 'absolute', right: 16, width: 72, height: 72, borderRadius: 36, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6, zIndex: 50 },
  workspace: { flex: 1, minHeight: 0, minWidth: 0 },
  content: { flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' },
  panel: { backgroundColor: colors.background, borderColor: colors.line, minHeight: 0 },
  // Keeps lines a comfortable length on computers; phones use the full width.
  column: { width: '100%', maxWidth: 860, alignSelf: 'center' },
  header: { backgroundColor: brand, backgroundImage: gradients.primary },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
  title: { fontSize: 20, fontWeight: '700', color: 'white' },
  subtitle: { fontSize: 14, color: 'white' },
  messages: { paddingHorizontal: 14, paddingVertical: 18, gap: 14 },
  bubble: { maxWidth: '85%', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18 },
  bubbleRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  botIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: brand, backgroundImage: gradients.primary },
  tryTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  starter: { flexGrow: 1, flexBasis: '46%', minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.gold },
  starterIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  starterText: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.ink },
  speaker: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  speakerOn: { backgroundColor: colors.green },
  botBubble: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  userBubble: { backgroundColor: brand, backgroundImage: gradients.primary, borderBottomRightRadius: 4 },
  botText: { color: colors.ink, fontSize: 17, lineHeight: 25 },
  userText: { color: 'white', fontSize: 17, lineHeight: 25 },
  card: { width: '92%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  photo: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.soft },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  cardMeta: { fontSize: 13, color: colors.ink, opacity: 0.8 },
  price: { fontSize: 15, fontWeight: '700', color: colors.green },
  chips: { gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.green },
  chipText: { fontSize: 14, color: colors.green, fontWeight: '700' },
  inputBar: { borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  aiNote: { maxWidth: '85%', marginTop: -4, marginLeft: 42, fontSize: 12, color: colors.ink },
  voiceNote: { paddingHorizontal: 14, paddingVertical: 6, fontSize: 14, color: colors.ink },
  voiceLang: { minWidth: 36, height: 36, paddingHorizontal: 6, borderRadius: 18, borderWidth: 1, borderColor: 'white', alignItems: 'center', justifyContent: 'center' },
  voiceLangText: { fontSize: 13, fontWeight: '700', color: 'white' },
  mic: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: '#C62828' },
  input: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 18, borderRadius: 25, borderWidth: 2, borderColor: colors.green, backgroundColor: colors.surface, color: colors.ink, fontSize: 17 },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: brand, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
}));
