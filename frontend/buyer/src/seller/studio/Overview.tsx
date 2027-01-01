// Overview, matched to the web Overview (studio.tsx and cute-pages.css): the page heading with Add property, three summary tiles,
// your latest properties as two cards to a row, the follow-ups due, drafts to review, then the inventory mix and the open conversations.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import type { SellerWorkspace } from '../workspace';
import { Badge, Button, Empty, Metric, Section, Bar, Avatar } from './common';
import { PropertyCard } from './PropertyCard';
import { canWrite, enquiriesFor, isDue, propertyTypes, recordsOf, latestPropertyFirst, propertyTitle, type Item, type StudioPage } from './model';
import { st } from './styles';

// The web's section title: a short violet-to-pink bar, then a bold title.
function SectionTitle({ title }: { title: string }) {
  return <View style={[st.row, { marginTop: 8 }]}>
    <View style={{ width: 6, height: 18, borderRadius: 6, backgroundColor: colors.green, backgroundImage: 'linear-gradient(180deg, #6534DC, #D63ABD)' }} />
    <Text accessibilityRole="header" style={[st.subheading, { fontSize: 16 }]}>{title}</Text>
  </View>;
}

// The web's mix colours, in order: violet, pink, sky, orange.
const mixColors = [colors.green, colors.pink, colors.sky, colors.amber];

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
      <Text accessibilityRole="header" style={{ flex: 1, color: colors.green, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 }}>Overview</Text>
      {writable && <Button label="Add property" icon="add" onPress={onAdd} />}
    </View>
    <View style={{ flexDirection: 'row', gap: 9 }}>
      <Metric value={properties.length} label="Total properties" icon="business-outline" tone="violet" onPress={() => onNavigate('Properties')} />
      <Metric value={properties.filter(p => p.published).length} label="Published listings" icon="globe-outline" tone="pink" onPress={() => onNavigate('Properties')} />
      <Metric value={pending} label="New enquiries" icon="chatbubbles-outline" tone="sky" onPress={() => onNavigate('Chats')} />
    </View>

    {!properties.length && <Empty title="Your first listing belongs here" text="Add a plot, apartment, house, commercial space or farm land."
      action={writable ? <Button label="Add your first property" icon="add" onPress={onAdd} /> : undefined} />}
    {!!latest.length && <SectionTitle title="Your latest properties" />}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {latest.map(property => <PropertyCard key={property.id} style={{ width: '48.5%' }} compact property={property} enquiries={enquiriesFor(records, property.id).length} onPress={() => onOpenProperty(property)} />)}
    </View>

    {due > 0 && <Pressable accessibilityRole="button" onPress={() => onNavigate('Chats')}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#EEE2C9', backgroundColor: '#FBF5E9' }, pressed && { opacity: 0.85 }]}>
      <Ionicons name="shield-checkmark-outline" size={19} color="#78571F" />
      <Text style={{ flex: 1, color: '#78571F', fontSize: 13 }}>Buyer follow-ups due</Text>
      <Text style={{ color: '#78571F', fontSize: 14, fontWeight: '800' }}>{due}</Text>
    </Pressable>}

    {!!drafts.length && <Section title="Drafts needing review" action={<Button label="View all" variant="ghost" onPress={() => onNavigate('Properties')} />}>
      {drafts.map(p => <Pressable key={p.id} accessibilityRole="button" onPress={() => onOpenProperty(p)} style={[st.between, { paddingVertical: 4 }]}>
        <View style={st.grow}><Text style={st.body}>{p.title}</Text><Text style={st.caption}>{p.type} · {p.village || p.city}</Text></View>
        <Badge label="Draft" />
      </Pressable>)}
    </Section>}

    <Section title="Your inventory mix">
      {propertyTypes.slice(0, 4).map((type, i) => <Bar key={type} label={type === 'Apartment' ? 'Apartments' : type + 's'} color={mixColors[i]} value={properties.filter(p => p.type === type).length} total={properties.length} />)}
    </Section>

    <Section title="Keep the conversation going" action={<Button label="View all" variant="ghost" onPress={() => onNavigate('Chats')} />}>
      {enquiries.length
        ? enquiries.slice(0, 3).map(e => <Pressable key={e.id} accessibilityRole="button" onPress={() => onOpenChat(e)} style={[st.row, { paddingVertical: 4 }]}>
          <Avatar name={e.name} />
          <View style={st.grow}>
            <Text style={st.body}>{e.name}</Text>
            <Text style={st.caption}>{propertyTitle(records, e.propertyId)} · {e.stage}</Text>
          </View>
          <Badge tone={isDue(e) ? 'warn' : undefined} label={isDue(e) ? 'Follow up due' : e.status} />
        </Pressable>)
        : <Empty title="Make your first connection" text="Buyer enquiries and follow-ups will appear here." />}
    </Section>
  </View>;
}
