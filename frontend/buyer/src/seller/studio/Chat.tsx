// One enquiry as a conversation: the buyer's messages and the seller's replies, with day dividers and read ticks.
// Sending saves the whole enquiry with the new message appended (the same write the web studio makes).
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppText as Text } from '../../AppText';
import { colors, isDarkTheme } from '../../theme';
import type { Perform, SellerWorkspace } from '../workspace';
import { Button, Sheet } from './common';
import { attempt, canWrite, chatDay, fromBuyer, hasUnseen, isAdmin, propertyTitle, type Item, type Notify } from './model';
import { st } from './styles';

type Message = { body: string; sender?: string; at: string };
const SHOWN = 50;

export function Chat({ enquiry, workspace, perform, notify, onClose }: { enquiry: Item; workspace: SellerWorkspace; perform: Perform; notify: Notify; onClose: () => void }) {
  const { records, user } = workspace;
  const [draft, setDraft] = useState(''), [sending, setSending] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const messages = (enquiry.messages as Message[] | undefined) || [];
  const shown = messages.slice(-SHOWN);
  const writable = canWrite(user.role), admin = isAdmin(user.role);

  // Opening a chat marks the buyer's newest message as seen. The write reloads the workspace, so this runs once per new message.
  useEffect(() => {
    if (!hasUnseen(enquiry)) return;
    void perform('seen', { id: enquiry.id, version: enquiry.version }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new message or a new seen time should trigger this
  }, [enquiry.id, messages.length, enquiry.sellerSeenAt]);

  // New messages keep the newest one in view.
  useEffect(() => { const timer = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 120); return () => clearTimeout(timer); }, [messages.length]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    const message: Message = { body, sender: user.userId, at: new Date().toISOString() };
    setSending(true);
    const saved = await attempt(() => perform('save', {
      kind: 'enquiry', id: enquiry.id, version: enquiry.version, data: { ...enquiry, messages: [...messages, message] },
    }), notify);
    setSending(false);
    if (saved) setDraft('');
  }
  async function decide(status: 'Accepted' | 'Declined') {
    const saved = await attempt(() => perform('save', {
      kind: 'enquiry', id: enquiry.id, version: enquiry.version, data: { ...enquiry, status },
    }), notify, 'Enquiry ' + status.toLowerCase());
    if (saved) onClose();
  }

  // Each message knows whether it starts a new day or a new run of messages from the same side, so the bubbles group as the web does.
  const rows = shown.map((message, index, all) => {
    const mine = !fromBuyer(enquiry, message), day = new Date(message.at).toDateString();
    const previous = all[index - 1];
    const previousDay = previous ? new Date(previous.at).toDateString() : '';
    const previousWho = previous ? (fromBuyer(enquiry, previous) ? 'b' : 's') : '';
    const who = mine ? 's' : 'b';
    return { message, index, mine, divider: day !== previousDay, first: day !== previousDay || who !== previousWho,
      read: mine && !!enquiry.buyerSeenAt && Date.parse(message.at) <= Date.parse(enquiry.buyerSeenAt) };
  });
  return <Sheet title={enquiry.name || 'Chat'} onClose={onClose}>
    <KeyboardAvoidingView style={st.grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 6 }}>
        <Text style={st.caption}>{propertyTitle(records, enquiry.propertyId)}</Text>
        <View style={{ alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: isDarkTheme() ? colors.soft : '#FFEECD' }}>
          <Text style={{ color: isDarkTheme() ? colors.muted : '#54656F', fontSize: 12, textAlign: 'center' }}>Chat inside iSmart Realty · No mobile numbers shared</Text>
        </View>
        {messages.length >= SHOWN && <View style={{ alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: isDarkTheme() ? colors.soft : '#FFEECD' }}>
          <Text style={{ color: isDarkTheme() ? colors.muted : '#54656F', fontSize: 12 }}>Showing the latest {SHOWN} messages.</Text>
        </View>}
        {admin && enquiry.status === 'Pending' && <View style={st.row}>
          <Button label="Accept enquiry" onPress={() => void decide('Accepted')} />
          <Button label="Decline" variant="ghost" onPress={() => void decide('Declined')} />
        </View>}
      </View>
      <ScrollView ref={scroller} style={st.grow} contentContainerStyle={{ padding: 16, gap: 6 }} keyboardShouldPersistTaps="handled">
        {rows.map(({ message, index, mine, divider, first, read }) => {
          return <View key={index} style={{ gap: 4, marginTop: first ? 8 : 0 }}>
            {divider && <Text style={[st.caption, { alignSelf: 'center', marginVertical: 6 }]}>{chatDay(message.at)}</Text>}
            <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', borderRadius: 9, borderTopRightRadius: mine ? 0 : 9, borderTopLeftRadius: mine ? 9 : 0,
              paddingHorizontal: 9, paddingTop: 6, paddingBottom: 4, gap: 2, shadowColor: '#0B141A', shadowOpacity: 0.13, shadowRadius: 1, shadowOffset: { width: 0, height: 1 }, elevation: 1,
              backgroundColor: isDarkTheme() ? (mine ? colors.soft : colors.surface) : (mine ? '#D9F1E5' : colors.surface) }}>
              <Text style={{ color: isDarkTheme() ? colors.ink : '#111B21', fontSize: 15, lineHeight: 21 }}>{message.body}</Text>
              <View style={[st.row, { alignSelf: 'flex-end', gap: 2 }]}>
                <Text style={{ color: colors.muted, fontSize: 11 }}>{new Date(message.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</Text>
                {mine && <Text accessibilityLabel={read ? 'Read by the buyer' : 'Sent'} style={{ marginLeft: 4, fontSize: 12, fontWeight: '700', letterSpacing: -2, color: read ? '#2196F3' : '#8a8f98' }}>✓✓</Text>}
              </View>
            </View>
          </View>;
        })}
        {!messages.length && <Text style={st.muted}>No messages recorded yet.</Text>}
      </ScrollView>
      {writable && <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
        <TextInput accessibilityLabel="Message to the buyer" value={draft} onChangeText={setDraft} placeholder="Type a message" placeholderTextColor={colors.muted}
          multiline maxLength={2000} style={[st.input, { flex: 1, maxHeight: 120, paddingTop: 10 }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!draft.trim() || sending} onPress={() => void send()}
          style={[{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }, (!draft.trim() || sending) && st.disabled]}>
          <Ionicons name="send" size={20} color="#FFFFFF" />
        </Pressable>
      </View>}
    </KeyboardAvoidingView>
  </Sheet>;
}
