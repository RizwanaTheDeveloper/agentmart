import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, Alert } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Screen } from '../../components';
import { ProfileAvatar } from '../../ProfileAvatar';
import { useAuth } from '../../auth/AuthProvider';
import { beginRoleSwitch } from '../../role-switch';
import { useBuyer } from '../../state';
import { colors, gradients, isDarkTheme, themed } from '../../theme';
import { t } from '../../i18n';

export default function BuyerProfile() {
  const auth = useAuth(), buyer = useBuyer();
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [confirmOut, setConfirmOut] = useState(false);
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

  // The Seller screen opens at once (it shows "Opening Seller Studio…"); the account's role changes on the server in the background.
  // If that fails, come back here and say why.
  function switchToSeller() {
    if (busy) return;
    setError('');
    router.replace('/seller');
    void beginRoleSwitch('SELLER', () => auth.switchRole('SELLER')).then(message => {
      if (!message) return;
      router.replace('/profile');
      Alert.alert(t('Could not switch accounts'), message);
    });
  }

  const switchButton = <Pressable accessibilityRole="button" accessibilityLabel={t('Switch to Seller account')} disabled={busy} onPress={switchToSeller} style={[s.switch, busy && s.disabled]}><Ionicons name="swap-horizontal-outline" size={22} color="#FFFFFF" /><Text style={[s.actionText, s.switchText]}>{t('Switch to Seller account')}</Text></Pressable>;

  return <Screen><View style={s.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} style={s.back}>
      <Ionicons name="arrow-back" size={22} color={colors.green} />
      <Text style={s.backText}>{t('Back')}</Text>
    </Pressable>
    <Text accessibilityRole="header" style={s.title}>{t('Your profile')}</Text>
    {auth.restoring ? <ActivityIndicator color={colors.green} /> : user ? <>
      <View style={s.identity}><View style={s.bubble} /><View style={s.avatarRing}><ProfileAvatar userId={user.id} name={user.name} size={72} /></View><View style={s.details}><Text style={s.name}>{user.name}</Text><Text style={s.email}>{user.email}</Text></View></View>
      {switchButton}<Pressable accessibilityRole="button" accessibilityLabel={t('Sign out')} disabled={busy} onPress={() => setConfirmOut(true)} style={[s.action, busy && s.disabled]}><Ionicons name="log-out-outline" size={22} color={colors.danger} /><Text style={[s.actionText, s.signOut]}>{busy ? t('Please wait...') : t('Sign out')}</Text></Pressable>
    </> : <>
      {switchButton}<Pressable accessibilityRole="button" accessibilityLabel={t('Sign out')} disabled={busy} onPress={() => setConfirmOut(true)} style={[s.action, busy && s.disabled]}><Ionicons name="log-out-outline" size={22} color={colors.danger} /><Text style={[s.actionText, s.signOut]}>{busy ? t('Please wait...') : t('Sign out')}</Text></Pressable>
    </>}
    {!!error && <Text accessibilityRole="alert" style={s.signOut}>{error}</Text>}
  </View>
  <Modal visible={confirmOut} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setConfirmOut(false)}>
    <View style={s.dialogScrim}>
      <Pressable accessibilityLabel={t('Cancel')} style={StyleSheet.absoluteFill} onPress={() => setConfirmOut(false)} />
      <View accessibilityViewIsModal style={s.dialog}>
        <View style={s.dialogRing}><View style={s.dialogIcon}><Ionicons name="log-out-outline" size={26} color={colors.danger} /></View></View>
        <Text accessibilityRole="header" style={s.dialogTitle}>{t('Sign out of iSmart Realty?')}</Text>
        <Text style={s.dialogText}>{t('You will need to sign in again to see your saved properties and enquiries.')}</Text>
        <View style={s.dialogActions}>
          <Pressable accessibilityRole="button" onPress={() => { setConfirmOut(false); void leave(); }} style={({ pressed }) => [s.dialogDanger, pressed && s.dialogPressed]}><Text style={s.dialogDangerText}>{t('Sign out')}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setConfirmOut(false)} style={({ pressed }) => [s.dialogCancel, pressed && s.dialogPressed]}><Text style={s.dialogCancelText}>{t('Cancel')}</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal></Screen>;
}

const s = themed(() => StyleSheet.create({
  // The soft look of Seller Studio's Profile (seller/app/cute-pages.css): a pastel identity card, a gradient switch button.
  card: { width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 26, padding: 18, gap: 16, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 40, paddingVertical: 4 },
  backText: { color: colors.green, fontSize: 15 },
  title: { fontSize: 26, fontWeight: '800', color: colors.green, letterSpacing: -0.4 },
  // The name and email sit beside the photo, lined up with its top (the photo's Remove link below it does not push them down).
  identity: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, padding: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.soft, backgroundImage: isDarkTheme() ? 'linear-gradient(135deg, #3B2B58, #4C2649)' : 'linear-gradient(135deg, #F1EBFE, #FDEAF6)' },
  bubble: { position: 'absolute', right: -30, top: -30, width: 110, height: 110, borderRadius: 55, backgroundColor: colors.green, opacity: 0.08 },
  avatarRing: { borderRadius: 40, boxShadow: '0 10px 20px -10px rgba(101,52,220,0.7)' },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#e1e7ed', alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 24, fontWeight: '700', color: colors.green },
  details: { flex: 1, minWidth: 0, gap: 4, paddingTop: 10 },
  name: { fontSize: 19, fontWeight: '800', color: colors.ink },
  email: { fontSize: 14, color: colors.muted, marginTop: 6 }, // a little below the name; the seller app does the same
  caption: { fontSize: 14, lineHeight: 21, color: colors.muted },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderWidth: 1, borderColor: colors.dangerSoft, borderRadius: 999, backgroundColor: colors.surface, paddingHorizontal: 14 },
  switch: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: colors.green, backgroundImage: gradients.primary, paddingHorizontal: 14, boxShadow: '0 14px 26px -14px rgba(214,58,189,0.8)' },
  switchText: { color: '#FFFFFF' },
  actionText: { fontSize: 15, fontWeight: '700', color: colors.green },
  signOut: { color: colors.danger },
  disabled: { opacity: 0.5 },
  dialogScrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(22,16,32,0.5)' },
  dialog: { width: '100%', maxWidth: 360, alignItems: 'center', paddingTop: 28, paddingHorizontal: 22, paddingBottom: 20, borderRadius: 24, backgroundColor: colors.surface, elevation: 12 },
  dialogRing: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(179,38,30,0.07)', marginBottom: 12 },
  dialogIcon: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerSoft },
  dialogTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  dialogText: { marginTop: 8, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  dialogActions: { alignSelf: 'stretch', gap: 10, marginTop: 24 },
  dialogDanger: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.danger },
  dialogDangerText: { fontSize: 16, fontWeight: '600', color: 'white' },
  dialogCancel: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  dialogCancelText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  dialogPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
}));
