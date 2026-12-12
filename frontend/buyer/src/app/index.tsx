import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { colors } from '../theme';

// The app opens on the login screen when nobody is signed in; a restored session goes straight to its content.
export default function Index() {
  const auth = useAuth();
  if (auth.restoring) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.green} /></View>;
  if (!auth.session) return <Redirect href="/login" />;
  return <Redirect href={auth.session.user.role === 'SELLER' ? '/seller' : '/discover'} />;
}
