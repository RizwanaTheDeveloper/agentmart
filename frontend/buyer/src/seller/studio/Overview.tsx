// Overview: the headline numbers, follow-ups that are due, the latest listings, drafts to review, the inventory mix, and open conversations.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import type { SellerWorkspace } from '../workspace';
import { Badge, Button, Empty, Metric, Section, Bar, Avatar } from './common';
import { PropertyCard } from './PropertyCard';
import { canWrite, enquiriesFor, isDue, propertyTypes, recordsOf, latestPropertyFirst, propertyTitle, type Item, type StudioPage } from './model';
import { st } from './styles';

export function Overview({ workspace, onNavigate, onOpenProperty, onOpenChat, onAdd }: {
  workspace: SellerWorkspace; onNavigate: (page: StudioPage) => void; onOpenProperty: (property: Item) => void; onOpenChat: (enquiry: Item) => void; onAdd: () => void;
}) {
  const { records, user } = workspace;
  const properties = recordsOf(records, 'property'), enquiries = recordsOf(records, 'enquiry');
  const pending = enquiries.filter(e => e.status === 'Pending').length;
  const due = enquiries.filter(e => isDue(e)).length;
  const drafts = properties.filter(p => !p.published).slice(0, 3);
  const writable = canWrite(user.role);
  const latest = [...properties].sort(latestPropertyFirst);

  return <View style={{ gap: 14 }}>
    <View style={st.between}>
      <Text style={st.heading}>Overview</Text>
      {writable && <Button label="Add property" icon="add" onPress={onAdd} />}
    </View>
    <View style={st.wrap}>
      <Metric value={properties.length} label="Total properties" note="In your inventory" icon="business-outline" onPress={() => onNavigate('Properties')} />
      <Metric value={properties.filter(p => p.published).length} label="Published listings" note="Ready for buyer discovery" icon="globe-outline" onPress={() => onNavigate('Properties')} />
      <Metric value={pending} label="New enquiries" note="Waiting for a response" icon="chatbubbles-outline" onPress={() => onNavigate('Chats')} />
    </View>

    {due > 0 && <Pressable accessibilityRole="button" onPress={() => onNavigate('Chats')} style={[st.panel, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
      <Ionicons name="shield-checkmark-outline" size={20} color={colors.green} />
      <Text style={[st.body, st.grow]}>Buyer follow-ups due</Text>
      <Text style={st.subheading}>{due}</Text>
    </Pressable>}

    {!properties.length && <Empty title="Your first listing belongs here" text="Add a plot, apartment, house, commercial space or farm land."
      action={writable ? <Button label="Add your first property" icon="add" onPress={onAdd} /> : undefined} />}
    {latest.map(property => <PropertyCard key={property.id} property={property} enquiries={enquiriesFor(records, property.id).length} onPress={() => onOpenProperty(property)} />)}

    {!!drafts.length && <Section title="Drafts needing review" action={<Button label="View all" variant="ghost" onPress={() => onNavigate('Properties')} />}>
      {drafts.map(p => <Pressable key={p.id} accessibilityRole="button" onPress={() => onOpenProperty(p)} style={[st.between, { paddingVertical: 4 }]}>
        <View style={st.grow}><Text style={st.body}>{p.title}</Text><Text style={st.caption}>{p.type} · {p.village || p.city}</Text></View>
        <Badge label="Draft" />
      </Pressable>)}
    </Section>}

    <Section title="Your inventory mix">
      {propertyTypes.slice(0, 4).map(type => <Bar key={type} label={type === 'Apartment' ? 'Apartments' : type + 's'} value={properties.filter(p => p.type === type).length} total={properties.length} />)}
    </Section>

    <Section title="Keep the conversation going" action={<Button label="View all" variant="ghost" onPress={() => onNavigate('Chats')} />}>
      {enquiries.length
        ? enquiries.slice(0, 3).map(e => <Pressable key={e.id} accessibilityRole="button" onPress={() => onOpenChat(e)} style={[st.row, { paddingVertical: 4 }]}>
          <Avatar name={e.name} />
          <View style={st.grow}>
            <Text style={st.body}>{e.name}</Text>
            <Text style={st.caption}>{propertyTitle(records, e.propertyId)} · {e.stage}</Text>
          </View>
          <Badge label={isDue(e) ? 'Follow up due' : e.status} />
        </Pressable>)
        : <Empty title="Make your first connection" text="Buyer enquiries and follow-ups will appear here." />}
    </Section>
  </View>;
}
