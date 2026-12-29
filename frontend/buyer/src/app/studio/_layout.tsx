// Seller pages that need no web page, one route each. Signed-in sellers only.
import { Redirect, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../auth/AuthProvider';

export default function StudioLayout() {
  const auth = useAuth();
  if (auth.restoring) return null;
  if (auth.session?.user.role !== 'SELLER') return <Redirect href="/seller" />;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1 }}><Stack screenOptions={{ headerShown: false, animation: 'fade' }} /></SafeAreaView>;
}
