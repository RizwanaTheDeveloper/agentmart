// Airaa in React Native (seller/app/seller-assistant.tsx). The conversation, voice, reading aloud, coins and saved
// history stay with the web panel underneath; this draws what it shows and presses its buttons.
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { clickNth } from '../lib/chat-scripts';
import type { Airaa } from '../lib/slot';
import { font } from '../lib/theme';

type Props = { airaa: Airaa; theme: 'light' | 'dark'; run: (script: string) => void };
type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const colours = {
  light: { page: '#FDF7FB', ink: '#2E2945', card: '#FFFFFF', line: '#EDE3F1', sub: '#514A66', price: '#6534DC', soft: '#EFE7FB', violet: '#6534DC', on: '#FFFFFF', chipLine: '#6534DC', tryLine: '#D7C1F2',
    head: 'linear-gradient(105deg, #6534DC, #C923C3)', field: '#FFFFFF', fieldLine: '#6534DC', hint: '#5A5470', button: 'linear-gradient(105deg, #6534DC, #C923C3)', buttonColor: '#6534DC', icon: '#FFFFFF', bar: '#FFFFFF' },
  dark: { page: '#19131F', ink: '#F5EFFA', card: '#251D2D', line: '#46364F', sub: '#BCACC8', price: '#B894F6', soft: '#382A51', violet: '#B894F6', on: '#19131F', chipLine: '#B894F6', tryLine: '#46364F',
    head: 'linear-gradient(105deg, #6534DC, #C923C3)', field: '#19131F', fieldLine: '#B894F6', hint: '#D6CBE0', button: '', buttonColor: '#B894F6', icon: '#19131F', bar: '#251D2D' },
};
const starterIcons: Icon[] = ['office-building-outline', 'bullhorn-outline', 'currency-inr', 'file-document-outline'];

// Typing into the web panel's box; sending waits until the page has taken the words in.
const type = (value: string) => `(()=>{const i=document.querySelector('.sa-input input');if(!i)return;Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),'value').set.call(i,${JSON.stringify(value)});i.dispatchEvent(new Event('input',{bubbles:true}));i.blur()})()`;
const submit = (value: string) => `${type(value)};setTimeout(()=>document.querySelector('form.sa-input')?.requestSubmit(),80)`;

export default function AiraaScreen({ airaa, theme, run }: Props) {
  const x = colours[theme];
  const scroll = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState(airaa.draft);
  // While the microphone listens the web page writes the words; they stay in the box when it stops.
  const [was, setWas] = useState(airaa.listening);
  if (was !== airaa.listening) { setWas(airaa.listening); if (!airaa.listening) setText(airaa.draft); }
  const value = airaa.listening ? airaa.draft : text;
  const canSend = !!value.trim() && !airaa.busy;
  // The web panel focuses its own box, which must not take the keyboard from this one.
  useEffect(() => { run('document.activeElement?.blur()'); }, [run, airaa.rows.length]);
  const toEnd = () => scroll.current?.scrollToEnd({ animated: true });
  function send() { if (canSend) { run(submit(value)); setText(''); } }
  const primary = x.button ? { backgroundImage: x.button, backgroundColor: x.buttonColor } : { backgroundColor: x.buttonColor };
  const bot = <View style={[s.bot, { backgroundImage: x.head, backgroundColor: '#6534DC' }]}><MaterialCommunityIcons name="robot-outline" size={20} color="#FFFFFF" /></View>;
  let speaker = -1, link = -1;

  return <KeyboardAvoidingView behavior="padding" style={[s.page, { backgroundColor: x.page }]}>
    <View style={[s.head, { backgroundImage: x.head, backgroundColor: '#6534DC' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => run(clickNth('.sa-back'))} style={s.back}><Feather name="arrow-left" size={22} color="#FFFFFF" /></Pressable>
      <View style={s.avatar}><MaterialCommunityIcons name="robot-outline" size={28} color="#6534DC" /></View>
      <View style={s.headCopy}><Text numberOfLines={1} style={s.title}>{airaa.title}</Text><Text numberOfLines={1} style={s.subtitle}>{airaa.subtitle}</Text></View>
      {airaa.clear && <Pressable accessibilityRole="button" accessibilityLabel={airaa.clear.label} disabled={airaa.clear.disabled} onPress={() => run(clickNth('.sa-clear'))}
        style={[s.clear, !!airaa.clear.text && { backgroundColor: '#C62828' }, airaa.clear.disabled && s.faded]}>{airaa.clear.text ? <Text style={s.headText}>{airaa.clear.text}</Text> : <Feather name="trash-2" size={20} color="#FFFFFF" />}</Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={airaa.language.label} disabled={airaa.language.disabled} onPress={() => run(clickNth('.sa-head .sa-voice-lang'))} style={[s.language, airaa.language.disabled && { opacity: 0.5 }]}><Text style={s.headText}>{airaa.language.text}</Text></Pressable>
    </View>

    <ScrollView ref={scroll} style={s.conversation} contentContainerStyle={s.messages} keyboardShouldPersistTaps="handled" onContentSizeChange={toEnd} onLayout={toEnd}>
      {airaa.rows.map((row, i) => {
        const mine = row.from === 'user';
        const playing = !!row.speaker?.on;
        const at = row.speaker ? ++speaker : -1;
        return <View key={i} style={[s.row, mine && { alignItems: 'flex-end' }]}>
          <View style={[s.line, mine && { justifyContent: 'flex-end' }]}>
            {!mine && bot}
            <View style={[s.bubble, mine ? [s.mine, { backgroundImage: x.head, backgroundColor: '#6534DC' }] : [s.theirs, { backgroundColor: x.card, borderColor: x.line }]]}><Text selectable style={[s.body, { color: mine ? '#FFFFFF' : x.ink }]}>{row.text}</Text></View>
            {row.speaker && <Pressable accessibilityRole="button" accessibilityLabel={row.speaker.label} accessibilityState={{ selected: playing }} onPress={() => run(clickNth('.sa-speaker', at))} style={[s.speaker, { backgroundColor: playing ? x.violet : x.soft }]}>
              <Ionicons name={playing ? 'stop' : 'volume-high-outline'} size={playing ? 14 : 18} color={playing ? x.on : x.violet} /></Pressable>}
          </View>
          {!!row.note && <Text style={[s.note, { color: x.sub }]}>{row.note}</Text>}
          {row.cards.map((card, j) => {
            const target = card.link ? ++link : -1;
            return <Pressable key={j} accessibilityRole={card.link ? 'button' : undefined} accessibilityLabel={card.link ? `${card.title}. ${card.link}` : undefined} disabled={!card.link} onPress={() => run(clickNth('.sa-card-link', target))} style={[s.card, { backgroundColor: x.card, borderColor: x.line }]}>
              {card.photo ? <Image source={{ uri: card.photo }} style={s.thumb} /> : <View style={[s.thumb, { backgroundColor: x.soft }]} />}
              <View style={s.cardCopy}>
                <Text numberOfLines={1} style={[s.cardTitle, { color: x.ink }]}>{card.title}</Text>
                {card.details.map((detail, k) => <Text key={k} numberOfLines={1} style={[s.cardSmall, { color: x.sub }]}>{detail}</Text>)}
                {!!card.other && <Text numberOfLines={1} style={[s.cardSmall, { color: x.sub, fontStyle: 'italic' }]}>{card.other}</Text>}
              </View>
              <Text style={[s.price, { color: x.price }]}>{card.price}</Text>
            </Pressable>;
          })}
        </View>;
      })}
      {airaa.busy && <View style={s.line}>{bot}<View style={[s.bubble, s.theirs, s.typing, { backgroundColor: x.card, borderColor: x.line }]}>{[0.4, 0.7, 1].map(o => <View key={o} style={[s.dot, { opacity: o, backgroundColor: x.sub }]} />)}</View></View>}
    </ScrollView>

    {airaa.starters && <View style={[s.try, { borderColor: x.line, backgroundColor: x.page }]}>
      <Text style={[s.tryTitle, { color: x.ink }]}>{airaa.starters.title}</Text>
      <View style={s.grid}>{airaa.starters.items.map((item, i) => <Pressable key={item} accessibilityRole="button" onPress={() => run(clickNth('.sa-try button', i))} style={[s.starter, { backgroundColor: x.card, borderColor: x.tryLine }]}>
        <View style={[s.starterIcon, { backgroundColor: x.soft }]}><MaterialCommunityIcons name={starterIcons[i % starterIcons.length]} size={15} color={x.violet} /></View>
        <Text style={[s.starterText, { color: x.ink }]}>{item}</Text></Pressable>)}</View>
    </View>}
    {airaa.chips.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipsBar} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
      {airaa.chips.map((chip, i) => <Pressable key={chip} accessibilityRole="button" disabled={airaa.busy} onPress={() => run(clickNth('.sa-chips button', i))} style={[s.chip, { backgroundColor: x.card, borderColor: x.chipLine }, airaa.busy && s.faded]}><Text style={[s.chipText, { color: x.violet }]}>{chip}</Text></Pressable>)}
    </ScrollView>}
    {airaa.notes.map(note => <Text key={note} accessibilityRole="alert" style={[s.voiceNote, { color: x.sub }]}>{note}</Text>)}

    <View style={[s.form, { backgroundColor: x.bar, borderColor: x.line }]}>
      <TextInput value={value} maxLength={500} editable={!airaa.listening} placeholder={airaa.placeholder} placeholderTextColor={x.hint} accessibilityLabel={airaa.inputLabel} returnKeyType="send" submitBehavior="submit" onSubmitEditing={send}
        onChangeText={next => { setText(next); run(type(next)); }} style={[s.input, { backgroundColor: x.field, borderColor: x.fieldLine, color: x.ink }]} />
      {airaa.mic && <Pressable accessibilityRole="button" accessibilityLabel={airaa.mic.label} disabled={airaa.busy} onPress={() => run(clickNth('.sa-mic'))} style={[s.round, { backgroundColor: airaa.listening ? '#C62828' : x.soft }, airaa.busy && s.faded]}>
        <Ionicons name={airaa.listening ? 'stop' : 'mic-outline'} size={airaa.listening ? 17 : 22} color={airaa.listening ? '#FFFFFF' : x.violet} /></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={airaa.sendLabel} disabled={!canSend} onPress={send} style={[s.round, primary, !canSend && s.faded]}><Feather name="send" size={19} color={x.icon} /></Pressable>
    </View>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  headCopy: { flex: 1, minWidth: 0 },
  title: { fontFamily: font, fontSize: 20, lineHeight: 25, fontWeight: '700', color: '#FFFFFF' },
  subtitle: { fontFamily: font, fontSize: 15, color: '#FFFFFF' },
  clear: { minWidth: 40, height: 40, borderRadius: 20, paddingHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  language: { minWidth: 40, height: 40, borderRadius: 20, paddingHorizontal: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)', backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  headText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  faded: { opacity: 0.6 },
  conversation: { flex: 1 },
  messages: { paddingVertical: 18, paddingHorizontal: 14, gap: 14 },
  row: { gap: 6, alignItems: 'flex-start' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' },
  bot: { width: 34, height: 34, borderRadius: 17, alignSelf: 'flex-start', marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  bubble: { flexShrink: 1, maxWidth: '85%', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18 },
  theirs: { borderWidth: 1, borderBottomLeftRadius: 4 },
  mine: { borderBottomRightRadius: 4 },
  body: { fontFamily: font, fontSize: 17, lineHeight: 25 },
  speaker: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  note: { maxWidth: '85%', marginLeft: 42, fontFamily: font, fontSize: 13 },
  card: { width: '92%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 7, borderRadius: 12, borderWidth: 1 },
  thumb: { width: 50, height: 50, borderRadius: 9 },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { fontFamily: font, fontSize: 15, fontWeight: '700' },
  cardSmall: { fontFamily: font, fontSize: 14 },
  price: { fontFamily: font, fontSize: 15, fontWeight: '700' },
  typing: { flexDirection: 'row', gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  try: { gap: 10, paddingTop: 12, paddingBottom: 6, paddingHorizontal: 14, borderTopWidth: 1 },
  tryTitle: { fontFamily: font, fontSize: 17, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  starter: { width: '48.5%', minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderRadius: 14 },
  starterIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  starterText: { flex: 1, fontFamily: font, fontSize: 14, lineHeight: 18, fontWeight: '600' },
  chipsBar: { flexGrow: 0 },
  chips: { gap: 8, paddingVertical: 10, paddingHorizontal: 14 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderRadius: 20 },
  chipText: { fontFamily: font, fontSize: 15, fontWeight: '700' },
  voiceNote: { paddingVertical: 6, paddingHorizontal: 14, fontFamily: font, fontSize: 15 },
  form: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1 },
  input: { flex: 1, minWidth: 0, height: 50, paddingHorizontal: 18, borderRadius: 25, borderWidth: 2, fontFamily: font, fontSize: 17 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
