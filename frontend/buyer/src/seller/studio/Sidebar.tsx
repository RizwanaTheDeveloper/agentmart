// The left panel of Seller Studio, as on the web: a full-height dark panel with the workspace sections, then the account sections.
// On wide screens it stays beside the page; on a phone the menu button slides it in from the left.
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import { Count } from './common';
import { pages, type StudioPage } from './model';

const workspacePages: StudioPage[] = ['Overview', 'Properties', 'Map', 'Chats', 'Documents', 'Research', 'Calculator', 'Reports', 'Wallet'];
const accountPages: StudioPage[] = ['Notifications', 'Profile', 'Settings'];

export function StudioSidebar({ page, alerts, chatsUnread, name, email, onChange, onClose }: {
  page: StudioPage; alerts: number; chatsUnread: number; name?: string; email?: string;
  onChange: (page: StudioPage) => void; onClose?: () => void;
}) {
  const item = (id: StudioPage) => {
    const entry = pages.find(p => p.id === id);
    if (!entry) return null;
    const on = page === id;
    const count = id === 'Chats' ? chatsUnread : id === 'Notifications' ? alerts : 0;
    return <Pressable key={id} accessibilityRole="button" accessibilityLabel={entry.label} accessibilityState={{ selected: on }} onPress={() => { onClose?.(); onChange(id); }}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? 'rgba(215,188,132,0.13)' : 'transparent' }, pressed && { opacity: 0.8 }]}>
      <Ionicons name={entry.icon} size={19} color={on ? '#FFFFFF' : 'rgba(255,255,255,0.78)'} />
      <Text style={{ flex: 1, fontSize: 14, fontWeight: on ? '700' : '500', color: on ? '#FFFFFF' : 'rgba(255,255,255,0.82)' }}>{entry.label}</Text>
      {count > 0 && <Count value={count} />}
    </Pressable>;
  };
  const label = { color: 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: '700' as const, letterSpacing: 1.2, marginTop: 12, marginBottom: 4, paddingHorizontal: 12 };
  return <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.deep, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, minHeight: 44 }}>
      <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800', letterSpacing: -0.4 }}>iSmart Realty</Text>
      {onClose && <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} hitSlop={8}><Ionicons name="close" size={26} color="#FFFFFF" /></Pressable>}
    </View>
    <View style={{ borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', padding: 12, gap: 2, marginBottom: 8 }}>
      <Text numberOfLines={1} style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>{name || 'Seller account'}</Text>
      {!!email && <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12 }}>{email}</Text>}
    </View>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 2, paddingBottom: 12 }}>
      <Text style={label}>WORKSPACE</Text>
      {workspacePages.map(item)}
      <Text style={label}>ACCOUNT</Text>
      {accountPages.map(item)}
    </ScrollView>
  </SafeAreaView>;
}
