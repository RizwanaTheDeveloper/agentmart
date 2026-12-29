// Chats: buyer enquiries as a list, with All / Unread / Read, a search box, and an unread count on each conversation.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import type { SellerWorkspace } from '../workspace';
import { Avatar, Button, Count, Empty, Pills } from './common';
import { canWrite, hasUnseen, propertyTitle, recordsOf, shortWhen, unseenCount, type Item } from './model';
import { st } from './styles';

type Filter = 'All' | 'Unread' | 'Read';

export default function Enquiries({ workspace, onOpen, onAdd }: { workspace: SellerWorkspace; onOpen: (enquiry: Item) => void; onAdd: () => void }) {
  const { records, user } = workspace;
  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');
  const enquiries = useMemo(() => recordsOf(records, 'enquiry').sort((a, b) => String(lastAt(b)).localeCompare(String(lastAt(a)))), [records]);
  const unread = enquiries.filter(hasUnseen).length;
  const rows = enquiries
    .filter(enquiry => {
      const needle = search.trim().toLowerCase();
      if (!needle) return true;
      return [enquiry.name, propertyTitle(records, enquiry.propertyId), lastBody(enquiry)].join(' ').toLowerCase().includes(needle);
    })
    .filter(enquiry => filter === 'All' || (filter === 'Unread') === hasUnseen(enquiry));
  const writable = canWrite(user.role);

  return <View style={{ gap: 12 }}>
    <View style={st.between}>
      <Text style={st.heading}>Chats</Text>
      {writable && <Button label="Add enquiry" icon="add" onPress={onAdd} />}
    </View>
    <Text style={st.muted}>Turn interest into a conversation. Chats stay inside the iSmart Realty app.</Text>
    <View style={st.search}>
      <Ionicons name="search" size={18} color={colors.muted} />
      <TextInput accessibilityLabel="Search chats" value={search} onChangeText={setSearch} placeholder="Search chats and buyers" placeholderTextColor={colors.muted} style={st.searchInput} />
    </View>
    <Pills label="Filter chats" value={filter} onChange={setFilter} options={[
      { value: 'All', label: 'All', count: enquiries.length },
      { value: 'Unread', label: 'Unread', count: unread },
      { value: 'Read', label: 'Read', count: enquiries.length - unread },
    ]} />
    {rows.map(enquiry => {
      const count = unseenCount(enquiry), last = lastBody(enquiry);
      return <Pressable key={enquiry.id} accessibilityRole="button" accessibilityLabel={`Chat with ${enquiry.name}`} onPress={() => onOpen(enquiry)}
        style={({ pressed }) => [st.panel, { flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed && { opacity: 0.9 }]}>
        <Avatar name={enquiry.name} />
        <View style={[st.grow, { gap: 2 }]}>
          <View style={st.between}>
            <Text style={st.subheading} numberOfLines={1}>{enquiry.name}</Text>
            <Text style={st.caption}>{shortWhen(lastAt(enquiry))}</Text>
          </View>
          <Text style={st.caption} numberOfLines={1}>{propertyTitle(records, enquiry.propertyId)}</Text>
          <View style={st.between}>
            <Text style={[hasUnseen(enquiry) ? st.subheading : st.muted, st.grow]} numberOfLines={1}>{last || enquiry.message || enquiry.stage}</Text>
            {count > 0 && <Count value={count} />}
          </View>
        </View>
      </Pressable>;
    })}
    {!rows.length && (search.trim() || filter !== 'All'
      ? <Empty title="No matching chats" text="Try another search or filter." />
      : <Empty title="No chats yet" text="Buyer messages from your listings will appear here." action={writable ? <Button label="Add enquiry" icon="add" onPress={onAdd} /> : undefined} />)}
  </View>;
}

// The newest message's time, or the enquiry's own time when nothing was sent yet.
function lastAt(enquiry: Item): string {
  const last = (enquiry.messages as { at: string }[] | undefined)?.at(-1);
  return last?.at || enquiry.updated || enquiry.created || '';
}
function lastBody(enquiry: Item): string {
  const last = (enquiry.messages as { body: string; sender?: string }[] | undefined)?.at(-1);
  if (!last) return '';
  return (last.sender === enquiry.buyerId || last.sender === 'buyer' ? '' : 'You: ') + last.body;
}
