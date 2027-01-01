// The top of Seller Studio and its bottom bar, as on the web: a header with the menu, the bell and the profile, and five sections at the bottom.
// The other sections open from the menu.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { Count } from './common';
import { StudioSidebar } from './Sidebar';
import { pages, type StudioPage } from './model';
import { st } from './styles';

const bottomPages: StudioPage[] = ['Overview', 'Properties', 'Map', 'Chats', 'Settings'];

// On wide screens the left panel is always visible, so the header has no menu button (onMenu is left out).
export function StudioHeader({ alerts, onMenu, onOpen }: { alerts: number; onMenu?: () => void; onOpen: (page: StudioPage) => void }) {
  return <View style={[st.between, { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line }]}>
    {onMenu
      ? <Pressable accessibilityRole="button" accessibilityLabel="Open menu" onPress={onMenu} hitSlop={6} style={[st.row, { minHeight: 44 }]}>
        <Ionicons name="menu-outline" size={26} color={colors.green} />
        <Text style={[st.subheading, { color: colors.green }]}>Workspace</Text>
      </Pressable>
      : <Text style={[st.subheading, { color: colors.green }]}>Workspace</Text>}
    <View style={st.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={alerts ? `Notifications, ${alerts} new` : 'Notifications'} onPress={() => onOpen('Notifications')} hitSlop={6}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="notifications-outline" size={24} color={colors.green} />
        {alerts > 0 && <View style={{ position: 'absolute', top: 6, right: 4 }}><Count value={alerts} /></View>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => onOpen('Profile')} hitSlop={6}>
        <Ionicons name="person-circle-outline" size={34} color={colors.green} />
      </Pressable>
    </View>
  </View>;
}

export function StudioBottomBar({ page, onChange, chatsUnread }: { page: StudioPage; onChange: (page: StudioPage) => void; chatsUnread: number }) {
  return <View style={[st.bottomBar]} accessibilityRole="tablist" accessibilityLabel="Seller Studio sections">
    {pages.filter(item => bottomPages.includes(item.id)).map(item => {
      const on = page === item.id;
      const badge = item.id === 'Chats' ? chatsUnread : 0;
      return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: on }} onPress={() => onChange(item.id)}
        style={st.bottomItem}>
        <View style={[st.bottomIcon, on && st.bottomIconOn]}>
          <Ionicons name={item.icon} size={20} color={on ? colors.onPrimary : colors.muted} />
          {badge > 0 && <View style={{ position: 'absolute', top: -4, right: -6 }}><Count value={badge} /></View>}
        </View>
        <Text style={[st.bottomLabel, on && { color: colors.green }]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}

// On a phone the left panel slides in from the left over the page (the web's drawer); a tap on the dark area closes it.
export function StudioMenu({ visible, alerts, chatsUnread, page, name, email, onClose, onChange }: {
  visible: boolean; alerts: number; chatsUnread: number; page: StudioPage; name?: string; email?: string;
  onClose: () => void; onChange: (page: StudioPage) => void;
}) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: 'rgba(20, 12, 34, 0.35)' }}>
      <View style={{ width: '78%', maxWidth: 340, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 16, elevation: 12 }}>
        <StudioSidebar page={page} alerts={alerts} chatsUnread={chatsUnread} name={name} email={email} onChange={onChange} onClose={onClose} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} style={{ flex: 1 }} />
    </View>
  </Modal>;
}
