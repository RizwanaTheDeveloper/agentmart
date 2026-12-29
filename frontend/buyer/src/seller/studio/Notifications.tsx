// Notifications: follow-ups that are due, chats with new buyer messages, and buyer saves and views on your listings.
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import type { SellerWorkspace } from '../workspace';
import { Empty, Section } from './common';
import { formatWhen, hasUnseen, isDue, propertyTitle, recordsOf, unseenCount, type Item } from './model';
import { st } from './styles';

type Activity = { id: string; kind: 'view' | 'save'; propertyId: string; at: string };

export function Notifications({ workspace, onOpenChat, onOpenProperty }: { workspace: SellerWorkspace; onOpenChat: (enquiry: Item) => void; onOpenProperty: (id: string) => void }) {
  const { records } = workspace;
  const enquiries = recordsOf(records, 'enquiry');
  const due = enquiries.filter(e => isDue(e));
  const unread = enquiries.filter(hasUnseen);
  const activity = ((workspace.activity || []) as Activity[]).slice(0, 20);
  const nothing = !due.length && !unread.length && !activity.length;

  return <View style={{ gap: 12 }}>
    <Text style={st.heading}>Notifications</Text>
    {nothing && <Empty title="All caught up" text="Follow-ups, new chat messages and buyer activity on your listings will appear here." />}
    {!!due.length && <Section title="Buyer follow-ups due">
      {due.map(e => <Row key={e.id} title={e.name} detail={`${propertyTitle(records, e.propertyId)} · due ${formatWhen(e.nextAt)}`} onPress={() => onOpenChat(e)} />)}
    </Section>}
    {!!unread.length && <Section title="New chat messages">
      {unread.map(e => <Row key={e.id} title={e.name} detail={`${unseenCount(e)} new ${unseenCount(e) === 1 ? 'message' : 'messages'} · ${propertyTitle(records, e.propertyId)}`} onPress={() => onOpenChat(e)} />)}
    </Section>}
    {!!activity.length && <Section title="Buyer activity">
      {activity.map(item => <Row key={item.id} title={item.kind === 'save' ? 'A buyer saved your property' : 'A buyer opened your property'}
        detail={`${propertyTitle(records, item.propertyId)} · ${formatWhen(item.at)}`} onPress={() => onOpenProperty(item.propertyId)} />)}
    </Section>}
  </View>;
}

function Row({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ gap: 2, paddingVertical: 6 }, pressed && { opacity: 0.8 }]}>
    <Text style={st.body}>{title}</Text>
    <Text style={st.caption}>{detail}</Text>
  </Pressable>;
}
