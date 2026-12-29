import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthProvider';
import SellerStudio from '../seller/SellerStudio';

// Seller side of the one app: the native Seller Studio (wallet, properties, calculators, research, settings).
export default function SellerWorkspace() {
  const auth = useAuth();
  async function signOut() {
    await auth.signOut();
    router.replace('/login');
  }
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1 }}><SellerStudio onSignOut={() => void signOut()} /></SafeAreaView>;
}
