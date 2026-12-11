import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Screen } from '../../components';
import { useAuth } from '../../auth/AuthProvider';
import { useBuyer } from '../../state';
import { colors, themed } from '../../theme';
import { t } from '../../i18n';

export default function BuyerProfile() {
  const auth = useAuth(), buyer = useBuyer();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const user = auth.session?.user || buyer.session?.user;

  async function leave() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      // Account first: while the account is still signed in, the buyer workspace would link itself back to it (state.tsx).
      await auth.signOut();
      await buyer.signOut();
      buyer.browse(false);
      router.replace({ pathname: '/login', params: { workspace: 'buyer', mode: 'login' } }); // straight to the sign-in screen
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  return <Screen><View style={s.card}>
    <Text accessibilityRole="header" style={s.title}>{t('Your profile')}</Text>
    {auth.restoring ? <ActivityIndicator color={colors.green} /> : user ? <>
      <View style={s.identity}><View style={s.avatar}><Text style={s.initial}>{user.name.slice(0, 1).toUpperCase()}</Text></View><View style={s.details}><Text style={s.name}>{user.name}</Text><Text style={s.email}>{user.email}</Text><Text style={s.caption}>{auth.session?.user.role === 'SELLER' ? t('Seller account') : t('Buyer account')}</Text></View></View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Buyer logout')} disabled={busy} onPress={() => void leave()} style={[s.action, busy && s.disabled]}><Ionicons name="log-out-outline" size={22} color={colors.danger} /><Text style={[s.actionText, s.signOut]}>{busy ? t('Please wait...') : t('Buyer logout')}</Text></Pressable>
    </> : <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Buyer logout')} disabled={busy} onPress={() => void leave()} style={[s.action, busy && s.disabled]}><Ionicons name="log-out-outline" size={22} color={colors.danger} /><Text style={[s.actionText, s.signOut]}>{busy ? t('Please wait...') : t('Buyer logout')}</Text></Pressable>
    </>}
    {!!error && <Text accessibilityRole="alert" style={s.signOut}>{error}</Text>}
  </View></Screen>;
}

const s = themed(() => StyleSheet.create({
  card: { width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 17, padding: 22, gap: 22 },
  title: { fontSize: 25, fontWeight: '700', color: colors.ink },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#e1e7ed', alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 24, fontWeight: '700', color: colors.green },
  details: { flex: 1, minWidth: 0, gap: 5 },
  name: { fontSize: 19, fontWeight: '600', color: colors.ink },
  email: { fontSize: 14, color: colors.muted },
  caption: { fontSize: 14, lineHeight: 21, color: colors.muted },
  action: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 42, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  actionText: { fontSize: 14, fontWeight: '600', color: colors.green },
  signOut: { color: colors.danger },
  disabled: { opacity: 0.5 },
}));
