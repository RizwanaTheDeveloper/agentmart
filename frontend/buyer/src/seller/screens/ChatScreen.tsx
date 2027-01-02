// One open conversation in React Native (the .chat-page of seller/app/studio.tsx). Messages, read ticks, sending and
// accept/decline all belong to the web page underneath.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Feather, Ionicons } from '@expo/vector-icons';
import type { ChatActions } from '../lib/chat-actions';
import type { Chat } from '../lib/slot';
import { font } from '../lib/theme';

type Props = { chat: Chat; theme: 'light' | 'dark'; actions: ChatActions };

const colours = {
  light: { page: '#FDECF3', head: 'linear-gradient(105deg, #6534DC, #C923C3)', avatar: '#D7CDE8', avatarText: '#6534DC', note: '#FFEECD', noteText: '#54656F', action: '#EFE7FB', actionLine: '#EDE3F1', actionText: '#6534DC',
    day: '#FFFFFF', dayText: '#54656F', buyer: '#FFFFFF', seller: '#F4EBFA', text: '#2E2945', time: '#828F9E', field: '#FFFFFF', fieldText: '#111B21', hint: '#6B6580', send: '#6534DC', sendOff: '#B994F0', sendIcon: '#EADDFB' },
  dark: { page: '#19131F', head: 'linear-gradient(105deg, #7445BA, #A83CA4)', avatar: '#37264B', avatarText: '#E0B5E9', note: '#262118', noteText: '#9DACB5', action: '#37264B', actionLine: '#46364F', actionText: '#D7C1F2',
    day: '#37264B', dayText: '#D7C1F2', buyer: '#2C2136', seller: '#442951', text: '#C0BBD7', time: '#BCACC8', field: '#2A202F', fieldText: '#D5E2E9', hint: '#958FA3', send: '#6534DC', sendOff: '#472B70', sendIcon: '#EADDFB' },
};

export default function ChatScreen({ chat, theme, actions }: Props) {
  const x = colours[theme];
  const scroll = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState(chat.draft);
  // The message just sent, to put it back in the box if the web page could not send it: it then holds the text again.
  const [sent, setSent] = useState('');
  useEffect(() => {
    if (!sent || chat.items.some(item => item.pending && item.body === sent)) return;
    const timer = setTimeout(() => { if (chat.draft === sent) setText(current => current || sent); setSent(''); }, 1500);
    return () => clearTimeout(timer);
  }, [sent, chat]);
  function send() {
    const body = text.trim();
    if (!body) return;
    actions.send(body); setSent(body); setText('');
  }
  const toEnd = () => scroll.current?.scrollToEnd({ animated: false });

  return <KeyboardAvoidingView behavior="padding" style={[s.page, { backgroundColor: x.page }]}>
    <View style={[s.head, { backgroundImage: x.head, backgroundColor: '#6534DC' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to chats" onPress={actions.back} style={s.back}><Feather name="arrow-left" size={23} color="#FFFFFF" /></Pressable>
      <View style={[s.avatar, { backgroundColor: x.avatar }]}><Text style={[s.avatarText, { color: x.avatarText }]}>{chat.initial}</Text></View>
      <View style={s.headCopy}><Text numberOfLines={1} style={s.name}>{chat.name}</Text><Text numberOfLines={1} style={s.property}>{chat.property}</Text></View>
    </View>
    {chat.notes.map(note => <Text key={note} style={[s.note, { backgroundColor: x.note, color: x.noteText }]}>{note}</Text>)}
    {chat.actions.length > 0 && <View style={s.actions}>{chat.actions.map((action, i) => <Pressable key={action.label} accessibilityRole="button" disabled={action.disabled} onPress={() => actions.decide(i)}
      style={[s.action, { backgroundColor: x.action, borderColor: x.actionLine }, action.disabled && { opacity: 0.5 }]}><Text style={[s.actionText, { color: x.actionText }]}>{action.label}</Text></Pressable>)}</View>}

    <ScrollView ref={scroll} showsVerticalScrollIndicator={false} style={s.conversation} contentContainerStyle={s.messages} keyboardShouldPersistTaps="handled" onContentSizeChange={toEnd} onLayout={toEnd}>
      {chat.items.map((item, i) => item.kind === 'day' ? <Text key={i} style={[s.day, { backgroundColor: x.day, color: x.dayText }]}>{item.body}</Text>
        : item.kind === 'empty' ? <Text key={i} style={[s.none, { color: x.time }]}>{item.body}</Text>
        : <View key={i} style={[s.bubble, item.mine ? [s.mine, { backgroundColor: x.seller }] : [s.theirs, { backgroundColor: x.buyer }], !item.first && s.continued, item.pending && { opacity: 0.7 }]}>
          <Text selectable style={[s.body, { color: x.text }]}>{item.body}</Text>
          <View style={s.meta}>
            <Text style={[s.time, { color: x.time }]}>{item.time}</Text>
            {item.pending ? <Ionicons name="time-outline" size={12} color={x.time} />
              : item.tick ? <Ionicons name={item.tick === 'read' ? 'checkmark-done' : 'checkmark'} size={15} color={item.tick === 'read' ? '#2196F3' : '#8A8F98'} /> : null}
          </View>
        </View>)}
    </ScrollView>

    {chat.canWrite && <View style={s.form}>
      <TextInput value={text} multiline maxLength={2000} placeholder={chat.placeholder} placeholderTextColor={x.hint} accessibilityLabel="Message to the buyer"
        onChangeText={value => { setText(value); actions.type(value); }} style={[s.input, { backgroundColor: x.field, color: x.fieldText }, !text && s.placeholder]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!text.trim()} onPress={send} style={[s.send, { backgroundColor: text.trim() ? x.send : x.sendOff }]}>
        <Ionicons name="send" size={21} color={text.trim() ? '#FFFFFF' : x.sendIcon} style={Platform.OS === 'web' ? undefined : s.sendIcon} />
      </Pressable>
    </View>}
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 76, paddingHorizontal: 14 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: font, fontSize: 22.4, fontWeight: '700' },
  headCopy: { flex: 1, gap: 4 },
  name: { fontFamily: font, fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  property: { fontFamily: font, fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  note: { alignSelf: 'center', marginTop: 10, marginBottom: 4, marginHorizontal: 12, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8, overflow: 'hidden', fontFamily: font, fontSize: 11.52, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8, marginHorizontal: 12, marginBottom: 4 },
  action: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 13 },
  actionText: { fontFamily: font, fontSize: 14, fontWeight: '600' },
  conversation: { flex: 1 },
  messages: { gap: 12, paddingTop: 6, paddingHorizontal: 12, paddingBottom: 10 },
  day: { alignSelf: 'center', marginTop: 10, marginBottom: 4, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 8, overflow: 'hidden', fontFamily: font, fontSize: 12 },
  none: { fontFamily: font, fontSize: 14, textAlign: 'center' },
  bubble: { maxWidth: '82%', paddingTop: 6, paddingHorizontal: 9, paddingBottom: 4, gap: 2, borderRadius: 9, boxShadow: '0 1px 1px rgba(11,20,26,0.13)' },
  mine: { alignSelf: 'flex-end', borderTopRightRadius: 0 },
  theirs: { alignSelf: 'flex-start', borderTopLeftRadius: 0 },
  continued: { borderTopLeftRadius: 9, borderTopRightRadius: 9, marginTop: -4 },
  body: { fontFamily: font, fontSize: 14, lineHeight: 21 },
  meta: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 6 },
  time: { fontFamily: font, fontSize: 11 },
  form: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 8, paddingHorizontal: 8, paddingBottom: 6 },
  input: { flex: 1, minHeight: 44, maxHeight: 130, paddingVertical: 11, paddingHorizontal: 18, borderRadius: 24, fontFamily: font, fontSize: 15 },
  placeholder: { fontStyle: 'italic' },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sendIcon: { marginLeft: 3 },
});
