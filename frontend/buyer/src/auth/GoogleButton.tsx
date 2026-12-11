import { requireOptionalNativeModule } from 'expo';
import * as WebBrowser from 'expo-web-browser';
import { createElement, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppText as Text } from '../AppText';
import { colors, themed } from '../theme';
import { useAuth } from './AuthProvider';
import type { AccountUser } from './client';
import { t } from '../i18n';

WebBrowser.maybeCompleteAuthSession();

// Google's multicolour "G" mark. Paths are Google's brand artwork.
const paths = [
  ['#FFC107', 'M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z'],
  ['#FF3D00', 'M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z'],
  ['#4CAF50', 'M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z'],
  ['#1976D2', 'M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z'],
] as const;

function GoogleLogo({ size = 20 }: { size?: number }) {
  // The browser draws a plain <svg>; phones use react-native-svg.
  if (Platform.OS === 'web') return createElement('svg', { width: size, height: size, viewBox: '0 0 48 48', 'aria-hidden': true, style: { flexShrink: 0 } }, ...paths.map(([fill, d]) => createElement('path', { key: fill, fill, d })));
  return <Svg width={size} height={size} viewBox="0 0 48 48">{paths.map(([fill, d]) => <Path key={fill} fill={fill} d={d} />)}</Svg>;
}

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || undefined;
const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() || undefined;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || undefined;
// The button only appears once at least one Google client ID is configured for the app build.
// Each platform needs its own client ID, so the button shows only where one exists.
export const googleConfigured = Platform.OS === 'android' ? !!androidClientId : Platform.OS === 'ios' ? !!iosClientId : !!webClientId;
// Expo Go lacks the ExpoApplication native module that Google's provider loads, so importing it there crashes the app.
// Google sign-in only works in the installed APK anyway, so the provider loads only where that module exists (and on web).
const inExpoGo = Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoApplication');
type GoogleProvider = typeof import('expo-auth-session/providers/google');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded conditionally so Expo Go never evaluates it
const Google: GoogleProvider | null = inExpoGo ? null : require('expo-auth-session/providers/google');

function LiveGoogleButton({ Google, role, disabled, onError, onDone }: { Google: GoogleProvider; role: AccountUser['role']; disabled: boolean; onError: (message: string) => void; onDone: (user: AccountUser) => void }) {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  // Google always accepts the reverse-client-ID scheme for an Android client, so use it as the return address.
  const androidRedirect = Platform.OS === 'android' && androidClientId ? `com.googleusercontent.apps.${androidClientId.replace('.apps.googleusercontent.com', '')}:/oauthredirect` : undefined;
  const [request, response, prompt] = Google.useIdTokenAuthRequest({ webClientId, androidClientId, iosClientId, ...(Platform.OS === 'web' && typeof window !== 'undefined' ? { redirectUri: window.location.origin } : androidRedirect ? { redirectUri: androidRedirect } : {}) });

  useEffect(() => {
    if (!response) return;
    // The Google hook exchanges native authorization codes before publishing this response.
    async function complete() {
      if (response?.type === 'success') {
        const idToken = response.params?.id_token || response.authentication?.idToken;
        if (!idToken) throw Error(t('Google did not return a sign-in token. Try again.'));
        const session = await auth.google(idToken, role);
        onDone(session.user);
      } else if (response?.type === 'error') {
        throw Error(t('Google sign-in failed. Try again.'));
      }
    }
    void complete().catch(e => onError((e as Error).message)).finally(() => setBusy(false));
    // Each published response is handled once using this attempt's account and callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return <Pressable accessibilityRole="button" accessibilityLabel={t('Continue with Google')} accessibilityState={{ disabled: disabled || busy || !request }} disabled={disabled || busy || !request} onPress={() => { onError(''); setBusy(true); void prompt().catch(() => { setBusy(false); onError(t('Google sign-in could not start.')); }); }} style={[s.button, (disabled || busy || !request) && s.disabled]}>
    <GoogleLogo />
    <Text style={s.text}>{busy ? t('Please wait…') : t('Continue with Google')}</Text>
  </Pressable>;
}

type Props = { role: AccountUser['role']; disabled: boolean; onError: (message: string) => void; onDone: (user: AccountUser) => void };

// Always shown. Where no Google client ID is set for this platform, it explains instead of failing.
export function GoogleButton(props: Props) {
  if (googleConfigured && Google) return <LiveGoogleButton Google={Google} {...props} />;
  const message = inExpoGo ? 'Google sign-in works in the installed app, not in Expo Go. Use your email or mobile number.' : 'Google sign-in is not set up yet. Use your email or mobile number.';
  return <Pressable accessibilityRole="button" accessibilityLabel={t('Continue with Google')} onPress={() => props.onError(t(message))} style={s.button}>
    <GoogleLogo />
    <Text style={s.text}>{t('Continue with Google')}</Text>
  </Pressable>;
}

const s = themed(() => StyleSheet.create({
  button: { minHeight: 54, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.green, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.5 },
}));
