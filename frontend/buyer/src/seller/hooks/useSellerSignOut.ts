// Signs out of the Seller server, then of the app, and opens the sign-in page.
import { router } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { sellerFetch } from './useSellerWorkspace';

export function useSellerSignOut(origin: string) {
  const auth = useAuth();
  const account = auth.session?.user.id || '';
  return async () => {
    await sellerFetch(origin, account, '/api/app-session', { method: 'DELETE' }).catch(() => undefined);
    await auth.signOut().catch(() => undefined);
    router.replace({ pathname: '/login', params: { workspace: 'seller', mode: 'login' } });
  };
}
