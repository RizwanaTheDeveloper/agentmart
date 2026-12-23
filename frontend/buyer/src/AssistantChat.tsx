// Airaa, the iSmart Realty assistant, searches published listings and answers app FAQs using server-side rules, with an optional AI backup on the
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
import ChatButton from './ChatButton';
import { gradients } from './palette';
import { colors, themed } from './theme';
import { t } from './i18n';
import { getAppPrefs } from './app-preferences';
import { startVoice, voiceAvailable, type VoiceError, type VoiceLang, type VoiceSession } from './voice-input';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { File } from 'expo-file-system';
import { speakAvailable, startSpeaking, type SpeakSession } from './speak';
import { spokenLang } from '../../shared/spoken-text';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useBuyer } from './state';
import { areaRates, chatAction, riskCheck, type ChatAction, type CheckPoint } from './chat-actions';

type BotListing = { id: string; title: string; type: string; purpose: string; price: number; area: number; unit: string; city: string; locality: string; bedrooms?: number; photo?: string };
type BotStats = { count: number; avg: number; min: number; max: number; rate?: number; unit?: string };
type BotAnswer = { reply: string; listings: BotListing[]; total: number; suggestions: string[]; query?: Record<string, unknown>; stats?: BotStats; ai?: boolean };
type Message = { id: number; from: 'user' | 'bot'; text: string; ai?: boolean; listings?: BotListing[]; stats?: BotStats; checks?: CheckPoint[] };

// Follow-up questions about the property in focus; chatAction() understands each of them.
const followUps: Record<ChatAction, string> = { risk: 'Is this property safe?', rates: 'What is the rate here?', save: 'Save this property' };
const checkIcons = { ok: ['checkmark-circle', '#1E8E3E'], warn: ['warning', '#B26A00'], info: ['information-circle', '#6534DC'] } as const;

const welcome = "Hi! I'm Airaa, your iSmart Realty assistant. Tell me what you're looking for, like \"2 BHK flat in Guntur under 60 lakhs\", or ask how something in the app works.";
const starters = ['2 BHK flats under 60 lakhs', 'Plots for sale', 'How do I contact a seller?', 'How do I check the EC?'];
const starterIcons = ['home-outline', 'map-outline', 'chatbubbles-outline', 'document-text-outline'] as const;
// White text stays readable on this purple in both the light and the dark theme.
const brand = '#6534DC';

// The mic listens in the app's language until another one is picked with the small button beside it.
// Airaa's switch: English, Telugu and Hindi. It sets both the voice and the language of Airaa's replies.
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
  const [open, setOpen] = useState(false), [area, setArea] = useState({ width: 0, height: 0 });
  const [messages, setMessages] = useState<Message[]>(() => [{ id: 0, from: 'bot', text: t(welcome) }]);
  const [suggestions, setSuggestions] = useState(() => starters.map(x => t(x)));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const context = useRef<Record<string, unknown> | undefined>(undefined);
  // The property that "this" means: the first card of the latest answer, or the last one acted on.
  const focus = useRef<string | undefined>(undefined);
  const store = useBuyer();
  const nextId = useRef(1);
  // The conversation is kept on this device, separately for each account and for guests, so it is still there after the app
  // restarts. Only the latest messages are kept.
  const historyKey = `agentmart-aira-chat-v1:${store.session?.user.id || 'guest'}`;
  const [restored, setRestored] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => {
    let active = true;
    setRestored(null);
    AsyncStorage.getItem(historyKey).then(raw => {
      if (!active) return;
      const saved = raw ? JSON.parse(raw) : null;
      const list: Message[] = Array.isArray(saved?.messages) ? saved.messages.filter((m: Message) => m && Number.isInteger(m.id) && (m.from === 'user' || m.from === 'bot') && typeof m.text === 'string') : [];
      if (list.length) {
        setMessages(list);
        nextId.current = Math.max(...list.map(m => m.id)) + 1;
        context.current = saved.context && typeof saved.context === 'object' ? saved.context : undefined;
        focus.current = typeof saved.focus === 'string' ? saved.focus : undefined;
        if (Array.isArray(saved.suggestions) && saved.suggestions.every((x: unknown) => typeof x === 'string')) setSuggestions(saved.suggestions.slice(0, 6));
      } else resetChat();
    }).catch(() => { if (active) resetChat(); }).finally(() => { if (active) setRestored(historyKey); });
    return () => { active = false; };
  }, [historyKey]);
  useEffect(() => {
    if (restored !== historyKey) return; // Wait until this account's history is loaded, so it is never overwritten by another's.
    const text = JSON.stringify({ messages: messages.slice(-100), context: context.current, focus: focus.current, suggestions });
    void AsyncStorage.setItem(historyKey, text).catch(() => undefined);
  }, [messages, suggestions, restored, historyKey]);
  useEffect(() => { if (!confirmClear) return; const timer = setTimeout(() => setConfirmClear(false), 4000); return () => clearTimeout(timer); }, [confirmClear]);

  function resetChat() {
    setMessages([{ id: 0, from: 'bot', text: t(welcome) }]);
    setSuggestions(starters.map(x => t(x)));
    nextId.current = 1; context.current = undefined; focus.current = undefined;
  }

  function clearChat() {
    if (!confirmClear) { setConfirmClear(true); return; }
    // The conversation is saved on the server as deleted, and it is removed from this device either way.
    void buyerApi('chat/delete', { method: 'POST', body: { role: 'buyer', messages: messages.map(m => ({ from: m.from, text: m.text })) } }).catch(() => undefined);
    setConfirmClear(false); stopSpeaking(); cancelVoice(); resetChat();
  }
  const voice = useRef<VoiceSession | null>(null);
  const [canSpeak] = useState(voiceAvailable);
  // Recording (for phones without built-in speech recognition): Android records AAC, iOS records M4A.
  const recordingOptions: RecordingOptions = Platform.OS === 'android' ? { ...RecordingPresets.HIGH_QUALITY, android: { ...RecordingPresets.HIGH_QUALITY.android, extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' } } : RecordingPresets.HIGH_QUALITY;
  const recorder = useAudioRecorder(recordingOptions);
  const [recording, setRecording] = useState(false), [transcribing, setTranscribing] = useState(false);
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
  const chatRoot = useRef<any>(null);
  useEffect(() => {
    if (Platform.OS !== 'android' || !open) return;
    const show = Keyboard.addListener('keyboardDidShow', event => {
      const keyboardTop = event.endCoordinates.screenY || windowHeight - event.endCoordinates.height;
      // Measure the bottom of the chat itself (not the focused input, which can be unavailable), and lift by exactly the part the keyboard covers.
      setTimeout(() => chatRoot.current?.measureInWindow?.((_x: number, y: number, _w: number, h: number) => {
        const hidden = Math.max(0, Math.round(y + h - keyboardTop));
        setLift(hidden);
        setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
      }), 100);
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

  // Recording for phones without built-in speech recognition (Expo Go): the clip goes to the server, which returns the text for the box.
  async function toggleRecording() {
    if (transcribing) return;
    if (!recording) {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) { setVoiceNote(t(voiceErrors.permission)); return; }
      stopSpeaking(); setVoiceNote('');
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
      const uri = recorder.uri;
      const token = store.session?.token;
      if (!uri) throw Error(t("I didn't hear anything. Please try again."));
      if (!token) throw Error(t('Sign in to use voice typing.'));
      const audio = await new File(uri).base64();
      const result = await buyerApi<{ text: string }>('transcribe', { method: 'POST', token, body: { audio, mime: Platform.OS === 'android' ? 'audio/aac' : 'audio/mp4', lang: voiceLang.value } });
      const heard = result.text.trim();
      if (!heard) setVoiceNote(t("I didn't hear anything. Please try again."));
      else setDraft(before => (before.trim() ? `${before.trim()} ` : '') + heard);
    } catch (error) {
      setVoiceNote(error instanceof Error ? error.message : t('Something went wrong. Please try again.'));
    } finally { setTranscribing(false); }
  }

  async function send(text: string) {
    const message = text.trim().slice(0, 500);
    if (!message || busy) return;
    cancelVoice(); stopSpeaking();
    setDraft('');
    setMessages(list => [...list, { id: nextId.current++, from: 'user', text: message }]);
    const action = focus.current ? chatAction(message) : undefined;
    if (action) return runAction(action, focus.current!);
    setBusy(true);
    // The last few messages let the AI backup follow the conversation. The welcome is left out.
    const history = messages.filter(m => m.id).slice(-6).map(m => ({ from: m.from, text: m.text }));
    try {
      const answer = await buyerApi<BotAnswer>('chat', { method: 'POST', body: { message, role: 'buyer', lang: voiceLang.value, context: context.current, history } });
      context.current = answer.query;
      if (answer.listings?.length) focus.current = answer.listings[0].id;
      setMessages(list => [...list, { id: nextId.current++, from: 'bot', text: answer.reply, ai: answer.ai, listings: answer.listings, stats: answer.listings?.length ? answer.stats : undefined }]);
      setSuggestions(answer.suggestions?.length ? answer.suggestions : starters.map(x => t(x)));
    } catch (error) {
      setMessages(list => [...list, { id: nextId.current++, from: 'bot', text: error instanceof Error ? error.message : 'Something went wrong. Please try again.' }]);
    } finally { setBusy(false); }
  }

  // A button under a card, or a follow-up such as "is this safe?". The question is shown as the buyer's message first.
  async function runAction(action: ChatAction, id: string, asked?: string) {
    if (busy) return;
    if (asked) { cancelVoice(); stopSpeaking(); setMessages(list => [...list, { id: nextId.current++, from: 'user', text: asked }]); }
    focus.current = id;
    const p = store.listings.find(x => x.id === id);
    const say = (text: string, checks?: CheckPoint[]) => setMessages(list => [...list, { id: nextId.current++, from: 'bot', text, checks }]);
    setSuggestions((Object.keys(followUps) as ChatAction[]).filter(x => x !== action).map(x => t(followUps[x])));
    if (!p) { say(t('This property is no longer listed. Ask me to search again.')); return; }
    if (action === 'save') {
      // Saving never removes: a second "save this" just says it is already saved.
      if (!store.ready) say(t('Your saved list is still loading. Try again in a moment.'));
      else if (store.saved.includes(p.id)) say(t('"{title}" is already in your Saved list.', { title: p.title }));
      else { store.save(p.id); say(t('Saved "{title}". Find it under Saved in the menu.', { title: p.title })); }
      return;
    }
    setBusy(true);
    try {
      if (action === 'risk') say(t('Here is what the records say about "{title}":', { title: p.title }), await riskCheck(p, store.session?.token));
      else say(await areaRates(p));
    } finally { setBusy(false); }
  }

  function openListing(id: string) {
    // The full-screen assistant would cover the property page, so close it first. The conversation is kept.
    setOpen(false);
    router.push({ pathname: '/property/[id]', params: { id } });
  }

  return <View style={s.workspace}>
    <View style={s.content} onLayout={event => { const { width, height } = event.nativeEvent.layout; setArea({ width, height }); }}>{children}
    {!open && !hideButton && <ChatButton area={area} bottomOffset={bottomOffset} onPress={() => setOpen(true)} />}
    </View>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: brand }}><SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.surface }}><View style={[s.panel, { flex: 1 }]}>{chat()}</View></SafeAreaView></SafeAreaView>
    </Modal>
  </View>;

  function chat() {
    const Root: any = Platform.OS === 'ios' ? KeyboardAvoidingView : View;
    // Before the first question the suggestions fill the empty page as large buttons; afterwards they are small ones above the typing box.
    const fresh = messages.length === 1 && !busy;
    return <Root ref={chatRoot} style={[{ flex: 1 }, Platform.OS === 'android' && { paddingBottom: lift }]} {...(Platform.OS === 'ios' ? { behavior: 'padding' } : {})}>
            <View style={s.header}><View style={[s.column, s.headerRow]}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={6} onPress={() => setOpen(false)} style={({ pressed }) => [s.back, pressed && { opacity: 0.7 }]}><Ionicons name="arrow-back" size={22} color="white" /></Pressable>
              <View style={s.avatar}><MaterialCommunityIcons name="robot-outline" size={28} color={brand} /></View>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={s.title}>{t('Airaa')}</Text>
                <Text style={s.subtitle}>{t('Find properties and get help')}</Text>
              </View>
              {messages.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={t(confirmClear ? 'Tap again to clear the chat' : 'Clear chat')} disabled={busy} hitSlop={6} onPress={clearChat} style={({ pressed }) => [confirmClear ? s.clearConfirm : s.back, (pressed || busy) && { opacity: 0.7 }]}>
                {confirmClear ? <Text style={s.clearText}>{t('Clear?')}</Text> : <Ionicons name="trash-outline" size={20} color="white" />}
              </Pressable>}
              <Pressable accessibilityRole="button" accessibilityLabel={`${t('Voice language')}: ${voiceLang.name}`} disabled={listening} hitSlop={6} onPress={() => { setVoiceNote(''); setPickedLang(voiceLangs[(voiceLangs.indexOf(voiceLang) + 1) % voiceLangs.length].value); }} style={[s.voiceLang, listening && { opacity: 0.5 }]}><Text style={s.voiceLangText}>{voiceLang.short}</Text></Pressable>
            </View></View>
            <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[s.column, s.messages]} keyboardShouldPersistTaps="handled">
              {messages.map(m => <View key={m.id} style={{ alignItems: m.from === 'user' ? 'flex-end' : 'flex-start', gap: 8 }}>
                <View style={[s.bubbleRow, m.from === 'user' && { justifyContent: 'flex-end' }, m.from === 'bot' && { alignItems: 'flex-start' }]}>
                  {m.from === 'bot' && <View style={s.botIcon}><MaterialCommunityIcons name="robot-outline" size={20} color="white" /></View>}
                  <View style={[s.bubble, { flexShrink: 1 }, m.from === 'user' ? s.userBubble : s.botBubble]}><Text selectable style={m.from === 'user' ? s.userText : s.botText}>{m.text}</Text></View>
                  {m.from === 'bot' && canReadAloud && <Pressable accessibilityRole="button" accessibilityLabel={t(speakingId === m.id ? 'Stop reading' : 'Read aloud')} accessibilityState={{ selected: speakingId === m.id }} hitSlop={6} onPress={() => toggleSpeaker(m)} style={({ pressed }) => [s.speaker, speakingId === m.id && s.speakerOn, pressed && { opacity: 0.7 }]}><Ionicons name={speakingId === m.id ? 'stop' : 'volume-high'} size={18} color={speakingId === m.id ? 'white' : colors.green} /></Pressable>}
                </View>
                {m.ai && <Text style={s.aiNote}>{t('AI answer. It can be wrong, so check important details.')}</Text>}
                {!!m.checks?.length && <View style={s.report}>{m.checks.map((c, i) => <View key={i} style={s.checkRow}>
                  <Ionicons name={checkIcons[c.level][0]} size={20} color={checkIcons[c.level][1]} />
                  <Text selectable style={s.checkText}>{c.text}</Text>
                </View>)}</View>}
                {m.stats && <View accessibilityRole="summary" style={s.stats}>
                  <View style={s.stat}><Text style={s.statValue}>{m.stats.count}</Text><Text style={s.statLabel}>{t(m.stats.count === 1 ? 'match' : 'matches')}</Text></View>
                  <View style={s.stat}><Text style={s.statValue}>{money(m.stats.avg)}</Text><Text style={s.statLabel}>{t('average')}</Text></View>
                  {m.stats.count > 1 && <View style={s.stat}><Text style={s.statValue}>{money(m.stats.min)} – {money(m.stats.max)}</Text><Text style={s.statLabel}>{t('range')}</Text></View>}
                  {!!m.stats.rate && <View style={s.stat}><Text style={s.statValue}>{money(m.stats.rate)}</Text><Text style={s.statLabel}>{t('per {unit}', { unit: m.stats.unit || '' })}</Text></View>}
                </View>}
                {m.listings?.map(p => <View key={p.id} style={s.cardWrap}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${p.title}, ${money(p.price)}`} onPress={() => openListing(p.id)} style={({ pressed }) => [s.card, pressed && { opacity: 0.8 }]}>
                    {p.photo ? <Image source={{ uri: p.photo }} style={s.photo} /> : <View style={[s.photo, s.noPhoto]}><Ionicons name="home-outline" size={22} color={colors.green} /></View>}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text numberOfLines={1} style={s.cardTitle}>{p.title}</Text>
                      <Text numberOfLines={1} style={s.cardMeta}>{[p.bedrooms ? `${p.bedrooms} BHK` : '', p.type, `${p.area} ${p.unit}`].filter(Boolean).join(' · ')}</Text>
                      <Text numberOfLines={1} style={s.cardMeta}>{[p.locality, p.city].filter(Boolean).join(', ')}</Text>
                    </View>
                    <Text style={s.price}>{money(p.price)}{p.purpose === 'Rent' ? t('/mo') : ''}</Text>
                  </Pressable>
                  <View style={s.actions}>
                    {([['risk', 'shield-checkmark-outline', 'Check risks'], ['rates', 'trending-up-outline', 'Area rate'], ['save', store.saved.includes(p.id) ? 'heart' : 'heart-outline', store.saved.includes(p.id) ? 'Saved' : 'Save']] as const).map(([action, icon, label]) =>
                      <Pressable key={action} accessibilityRole="button" accessibilityLabel={`${t(label)}: ${p.title}`} disabled={busy} onPress={() => void runAction(action, p.id, `${t(followUps[action])} (${p.title})`)} style={({ pressed }) => [s.action, (pressed || busy) && { opacity: 0.6 }]}>
                        <Ionicons name={icon} size={16} color={action === 'save' && store.saved.includes(p.id) ? colors.saved : colors.green} />
                        <Text style={s.actionText}>{t(label)}</Text>
                      </Pressable>)}
                  </View>
                </View>)}
              </View>)}
              {busy && <View style={s.bubbleRow}><View style={s.botIcon}><MaterialCommunityIcons name="robot-outline" size={20} color="white" /></View><View style={[s.bubble, s.botBubble]}><ActivityIndicator size="small" color={colors.green} /></View></View>}
            </ScrollView>
            {fresh && <View style={[s.column, s.tryDock]}>
              <Text style={s.tryTitle}>{t('Try asking')}</Text>
              <View style={s.starters}>{suggestions.map((x, i) => <Pressable key={x} accessibilityRole="button" onPress={() => void send(x)} style={({ pressed }) => [s.starter, pressed && { opacity: 0.7 }]}>
                <View style={s.starterIcon}><Ionicons name={starterIcons[i % starterIcons.length]} size={15} color={colors.green} /></View>
                <Text style={s.starterText}>{x}</Text>
              </Pressable>)}</View>
            </View>}
            {!fresh && suggestions.length > 0 && <View style={s.column}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
              {suggestions.map(x => <Pressable key={x} accessibilityRole="button" disabled={busy} onPress={() => void send(x)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}><Text style={s.chipText}>{x}</Text></Pressable>)}
            </ScrollView></View>}
            {(recording || transcribing) && <View accessibilityLiveRegion="polite" style={[s.column, s.statusRow]}>
              {transcribing ? <ActivityIndicator size="small" color={colors.green} /> : <View style={s.recordDot} />}
              <Text style={s.statusText}>{recording ? t('Recording… tap the red stop button when you finish') : t('Turning your voice into text…')}</Text>
            </View>}
            {!!voiceNote && <Text accessibilityRole="alert" style={[s.column, s.voiceNote]}>{voiceNote}</Text>}
            <View style={s.inputBar}><View style={[s.column, s.inputRow]}>
              <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={() => void send(draft)} editable={!listening && !recording && !transcribing} placeholder={t(listening ? 'Listening…' : recording ? 'Recording… tap the stop button' : transcribing ? 'Turning your voice into text…' : 'Ask about properties or the app')} placeholderTextColor={colors.ink + 'C7'} accessibilityLabel={t('Message to Airaa')} maxLength={500} returnKeyType="send" submitBehavior="submit" style={s.input} />
              {(canSpeak || !!store.session?.token) && <Pressable accessibilityRole="button" accessibilityLabel={t(canSpeak ? (listening ? 'Stop listening' : 'Ask by voice') : (recording ? 'Stop recording' : 'Record voice'))} accessibilityState={{ selected: listening || recording }} disabled={busy || transcribing} onPress={canSpeak ? toggleVoice : () => void toggleRecording()} style={[s.mic, (listening || recording) && s.micOn, (busy || transcribing) && { opacity: 0.5 }]}>{transcribing ? <ActivityIndicator color={colors.green} /> : <Ionicons name={listening || recording ? 'stop' : 'mic'} size={22} color={listening || recording ? 'white' : colors.green} />}</Pressable>}
              {/* With a mic, Send appears once something is typed, which leaves room for the whole hint on phones. */}
              {(!canSpeak || !!draft.trim()) && <Pressable accessibilityRole="button" accessibilityLabel={t('Send message')} disabled={!draft.trim() || busy} onPress={() => void send(draft)} style={[s.send, (!draft.trim() || busy) && { opacity: 0.6 }]}><Ionicons name="send" size={20} color="white" /></Pressable>}
            </View></View>
          </Root>;
  }
}

const s = themed(() => StyleSheet.create({
  workspace: { flex: 1, minHeight: 0, minWidth: 0 },
  content: { flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' },
  panel: { backgroundColor: colors.background, borderColor: colors.line, minHeight: 0 },
  // Keeps lines a comfortable length on computers; phones use the full width.
  column: { width: '100%', maxWidth: 860, alignSelf: 'center' },
  header: { backgroundColor: brand, backgroundImage: gradients.primary },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  clearConfirm: { height: 40, paddingHorizontal: 12, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C62828' },
  clearText: { fontSize: 14, fontWeight: '700', color: 'white' },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
  title: { fontSize: 20, fontWeight: '700', color: 'white' },
  subtitle: { fontSize: 14, color: 'white' },
  messages: { paddingHorizontal: 14, paddingVertical: 18, gap: 14 },
  bubble: { maxWidth: '85%', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18 },
  bubbleRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  botIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: brand, backgroundImage: gradients.primary },
  tryTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  // "Try asking" sits right above the typing box.
  tryDock: { gap: 10, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.background },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  starter: { flexGrow: 1, flexBasis: '46%', minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.gold },
  starterIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  starterText: { flex: 1, fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.ink },
  speaker: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  speakerOn: { backgroundColor: colors.green },
  botBubble: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  userBubble: { backgroundColor: brand, backgroundImage: gradients.primary, borderBottomRightRadius: 4 },
  botText: { color: colors.ink, fontSize: 17, lineHeight: 25 },
  userText: { color: 'white', fontSize: 17, lineHeight: 25 },
  report: { width: '92%', gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  checkText: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
  stats: { width: '92%', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, minWidth: 90, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.soft },
  statValue: { fontSize: 15, fontWeight: '700', color: colors.ink },
  statLabel: { fontSize: 12, color: colors.ink, opacity: 0.8 },
  cardWrap: { width: '92%', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 4 },
  action: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  actionText: { fontSize: 13, fontWeight: '600', color: colors.green },
  card: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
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
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  statusText: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.ink },
  recordDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#C62828' },
  voiceLang: { minWidth: 36, height: 36, paddingHorizontal: 6, borderRadius: 18, borderWidth: 1, borderColor: 'white', alignItems: 'center', justifyContent: 'center' },
  voiceLangText: { fontSize: 13, fontWeight: '700', color: 'white' },
  mic: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: '#C62828' },
  input: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 18, borderRadius: 25, borderWidth: 2, borderColor: colors.green, backgroundColor: colors.surface, color: colors.ink, fontSize: 17 },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: brand, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
}));
