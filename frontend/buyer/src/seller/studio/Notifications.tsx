// Notifications: one list, newest first, like the web Seller Studio. New buyer enquiries, follow-ups that are due, and buyer
// views and saves on your listings. Tap a row to open the chat or the property.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import type { SellerWorkspace } from '../workspace';
import { formatWhen, isDue, propertyTitle, recordsOf, type Item } from './model';
import { st } from './styles';

type Activity = { id: string; kind: 'view' | 'save'; propertyId: string; at: string };
type Notice = { id: string; kind: 'new' | 'due' | 'view' | 'save'; enquiry?: Item; propertyId?: string; title: string; at: string };

// The web's tones: violet for new enquiries, orange for follow-ups, pink for saves and sky for views.
const tones = (): Record<Notice['kind'], { icon: keyof typeof Ionicons.glyphMap; color: string; tint: string }> => ({
  new: { icon: 'chatbubbles-outline', color: colors.green, tint: colors.tint },
  due: { icon: 'time-outline', color: colors.amber, tint: colors.amberTint },
  save: { icon: 'bookmark-outline', color: colors.pink, tint: colors.pinkTint },
  view: { icon: 'eye-outline', color: colors.sky, tint: colors.skyTint },
});

export function Notifications({ workspace, onOpenChat, onOpenProperty }: { workspace: SellerWorkspace; onOpenChat: (enquiry: Item) => void; onOpenProperty: (id: string) => void }) {
  const { records } = workspace;
  const enquiries = recordsOf(records, 'enquiry');
  const activity = ((workspace.activity || []) as Activity[]);
  const notices: Notice[] = [
    ...enquiries.filter(e => e.status === 'Pending').map(e => ({ id: 'new:' + e.id, kind: 'new' as const, enquiry: e, title: `New enquiry from ${e.name || 'a buyer'}`, at: String(e.created ?? '') })),
    ...enquiries.filter(e => isDue(e)).map(e => ({ id: 'due:' + e.id, kind: 'due' as const, enquiry: e, title: `Follow-up due with ${e.name || 'a buyer'}`, at: String(e.nextAt ?? '') })),
    ...activity.map(a => ({ id: a.id, kind: a.kind, propertyId: a.propertyId, title: a.kind === 'save' ? 'A buyer saved your property' : 'A buyer opened your property', at: a.at })),
  ].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)).slice(0, 50);

  return <View style={{ gap: 12 }}>
    <Text style={{ color: colors.green, fontSize: 28, fontWeight: '800' }}>Notifications</Text>
    {notices.length ? <View style={{ borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' }}>
      {notices.map((notice, index) => {
        const tone = tones()[notice.kind];
        const detail = [propertyTitle(records, String(notice.enquiry?.propertyId || notice.propertyId || '')) || (notice.enquiry ? 'Property enquiry' : 'Property'), formatWhen(notice.at)].join(' · ');
        return <Pressable key={notice.id} accessibilityRole="button" accessibilityLabel={notice.title}
          onPress={() => notice.enquiry ? onOpenChat(notice.enquiry) : notice.propertyId && onOpenProperty(notice.propertyId)}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }, pressed && { backgroundColor: colors.soft }]}>
          <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tint }}>
            <Ionicons name={tone.icon} size={19} color={tone.color} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '700' }}>{notice.title}</Text>
            <Text style={st.caption}>{detail}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>;
      })}
    </View> : <View style={{ borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 30, alignItems: 'center', gap: 8 }}>
      <View style={{ width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green }}>
        <Ionicons name="notifications-outline" size={30} color="#FFFFFF" />
      </View>
      <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '800' }}>You are all caught up</Text>
      <Text style={[st.emptyText, { textAlign: 'center' }]}>New buyer enquiries, follow-ups that are due, and buyers opening or saving your properties will appear here.</Text>
    </View>}
  </View>;
}
