import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { colors } from '../theme';

// The app opens straight into its content, like a normal app. Signing in and out happens from the Profile tab.
export default function Index() {
  const auth = useAuth();
  if (auth.restoring) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.green} /></View>;
  return <Redirect href={auth.session?.user.role === 'SELLER' ? '/seller' : '/discover'} />;
}
