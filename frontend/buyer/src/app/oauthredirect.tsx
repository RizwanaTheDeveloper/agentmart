import { router } from 'expo-router';
import { useEffect } from 'react';

// Google's sign-in returns to the app at "<reverse client id>:/oauthredirect". expo-auth-session reads the result itself,
// so this route only has to step out of the way and return to the screen that started the sign-in.
export default function OAuthRedirect() {
  useEffect(() => {
    const timer = setTimeout(() => { if (router.canGoBack()) router.back(); else router.replace('/login'); }, 0);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
