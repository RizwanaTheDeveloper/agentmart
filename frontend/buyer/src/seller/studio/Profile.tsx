// Profile: who is signed in, with the switch to the Buyer account and sign out (which asks first).
// Laid out like the web Seller Studio profile: one card, a soft identity box, and two pill buttons.
import { Alert, Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import type { SellerWorkspace } from '../workspace';
import { st } from './styles';

const roleLabels: Record<string, string> = { owner: 'Owner', manager: 'Manager', agent: 'Agent', viewer: 'Viewer' };

export function Profile({ workspace, onSwitchBuyer, onSignOut }: { workspace: SellerWorkspace; onSwitchBuyer: () => void; onSignOut: () => void }) {
  const { user } = workspace;
  function confirmSignOut() {
    Alert.alert('Sign out of Seller Studio?', 'You will need to sign in again to open Seller Studio.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: onSignOut },
    ]);
  }
  return <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', gap: 16, padding: 18, borderRadius: 26, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' }}>
    <Text style={{ color: colors.green, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>Your profile</Text>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16, padding: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.tint, backgroundImage: 'linear-gradient(135deg, #F1EBFE 0%, #FDEAF6 100%)' }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E1E7ED', boxShadow: '0 10px 20px -10px rgba(101,52,220,0.7)' }}>
        <Text style={{ color: colors.green, fontSize: 30, fontWeight: '700' }}>{(user.name || '?').slice(0, 1).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4, paddingTop: 10 }}>
        <Text style={{ color: colors.ink, fontSize: 19, fontWeight: '800' }}>{user.name || 'Seller account'}</Text>
        <Text style={{ color: colors.muted, fontSize: 14 }}>{user.email || ''}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{roleLabels[user.role] || user.role} · {workspace.workspace.name}</Text>
      </View>
    </View>
    <Pressable accessibilityRole="button" onPress={onSwitchBuyer} style={({ pressed }) => [{ minHeight: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: colors.green, backgroundImage: 'linear-gradient(105deg, #6534DC, #C923C3)', boxShadow: '0 14px 26px -14px rgba(214,58,189,0.8)' }, pressed && { opacity: 0.85 }]}>
      <Text style={{ color: colors.onPrimary, fontSize: 15, fontWeight: '700' }}>Switch to Buyer account</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={confirmSignOut} style={({ pressed }) => [{ minHeight: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, borderWidth: 1, borderColor: '#FCE8EE', backgroundColor: colors.surface }, pressed && { opacity: 0.85 }]}>
      <Text style={{ color: colors.danger, fontSize: 15, fontWeight: '700' }}>Sign out</Text>
    </Pressable>
  </View>;
}
