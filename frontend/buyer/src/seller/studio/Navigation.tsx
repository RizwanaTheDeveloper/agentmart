// The top of Seller Studio: the workspace name, the bell and profile button, and the row of sections (the web's left panel, as tabs).
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { Avatar, Count } from './common';
import { pages, type StudioPage } from './model';
import { st } from './styles';

export function StudioHeader({ workspaceName, userName, alerts, onOpen }: { workspaceName: string; userName: string; alerts: number; onOpen: (page: StudioPage) => void }) {
  return <View style={[st.between, { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.line }]}>
    <View style={st.grow}>
      <Text style={st.subheading} numberOfLines={1}>Seller Studio</Text>
      <Text style={st.caption} numberOfLines={1}>{workspaceName || 'Your workspace'}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={alerts ? `Notifications, ${alerts} new` : 'Notifications'} onPress={() => onOpen('Notifications')} hitSlop={6}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="notifications-outline" size={22} color={colors.ink} />
      {alerts > 0 && <View style={{ position: 'absolute', top: 6, right: 4 }}><Count value={alerts} /></View>}
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`Profile, ${userName || 'your account'}`} onPress={() => onOpen('Profile')} hitSlop={6}>
      <Avatar name={userName} />
    </Pressable>
  </View>;
}

export function StudioTabs({ page, onChange, chatsUnread, alerts }: { page: StudioPage; onChange: (page: StudioPage) => void; chatsUnread: number; alerts: number }) {
  return <View style={st.tabs}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabsRow} accessibilityLabel="Seller Studio sections">
      {pages.map(item => {
        const on = page === item.id;
        const badge = item.id === 'Chats' ? chatsUnread : item.id === 'Notifications' ? alerts : 0;
        return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: on }} onPress={() => onChange(item.id)}
          style={[st.tab, on && st.tabOn]}>
          <Ionicons name={item.icon} size={17} color={on ? '#FFFFFF' : colors.muted} />
          <Text style={[st.tabText, on && st.tabTextOn]}>{item.label}</Text>
          {badge > 0 && <Count value={badge} />}
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}
