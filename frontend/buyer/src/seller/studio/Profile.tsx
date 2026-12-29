// Profile: who is signed in, with the switch to the Buyer account and sign out (which asks first).
import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { colors } from '../../theme';
import type { SellerWorkspace } from '../workspace';
import { Avatar, Button, Section } from './common';
import { st } from './styles';

const roleLabels: Record<string, string> = { owner: 'Owner', manager: 'Manager', agent: 'Agent', viewer: 'Viewer' };

export function Profile({ workspace, onSwitchBuyer, onSignOut }: { workspace: SellerWorkspace; onSwitchBuyer: () => void; onSignOut: () => void }) {
  const { user } = workspace;
  function confirmSignOut() {
    Alert.alert('Sign out?', 'You will need to sign in again to open Seller Studio.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: onSignOut },
    ]);
  }
  return <View style={{ gap: 12 }}>
    <Text style={st.heading}>Your profile</Text>
    <Section title="Account">
      <View style={[st.row, { paddingVertical: 4 }]}>
        <Avatar name={user.name} />
        <View style={st.grow}>
          <Text style={st.subheading}>{user.name || 'Seller account'}</Text>
          <Text style={st.caption}>{user.email || ''}</Text>
          <Text style={st.caption}>{roleLabels[user.role] || user.role} · {workspace.workspace.name}</Text>
        </View>
      </View>
    </Section>
    <Button label="Switch to Buyer account" variant="ghost" icon="swap-horizontal-outline" onPress={onSwitchBuyer} />
    <Button label="Sign out" variant="danger" icon="log-out-outline" onPress={confirmSignOut} />
    <View style={[st.row, { gap: 6 }]}>
      <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
      <Text style={st.caption}>Your role decides what you can change. Owners and managers run the workspace; agents work on their own listings; viewers only read.</Text>
    </View>
  </View>;
}
