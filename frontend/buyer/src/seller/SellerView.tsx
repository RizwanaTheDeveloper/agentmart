import { router } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import SellerStudio from './SellerStudio';

// Seller Studio in the one AgentMart app: native screens on Android and iOS, and the same screens on web.
export default function SellerView() {
  const auth = useAuth();
  // Signing out returns to the seller sign-in screen, not the buyer app.
  function signOut() {
    void auth.signOut().catch(() => undefined).finally(() => router.replace({ pathname: '/login', params: { workspace: 'seller' } }));
  }
  return <SellerStudio onSignOut={signOut} />;
}
