import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { showMessage } from '../../dialogs';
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
      showMessage(t('Could not switch accounts'), t(message));
    });
  }

  const switchButton = <Pressable accessibilityRole="button" accessibilityLabel={t('Switch to Seller account')} disabled={busy} onPress={switchToSeller} style={[s.switch, busy && s.disabled]}><Ionicons name="swap-horizontal-outline" size={22} color="#FFFFFF" /><Text style={[s.actionText, s.switchText]}>{t('Switch to Seller account')}</Text></Pressable>;

  const signOutButton = <Pressable accessibilityRole="button" accessibilityLabel={t('Sign out')} disabled={busy} onPress={() => setConfirmOut(true)} style={({ pressed }) => [s.action, busy && s.disabled, pressed && s.dialogPressed]}><Ionicons name="log-out-outline" size={22} color={colors.danger} /><Text style={[s.actionText, s.signOut]}>{busy ? t('Please wait...') : t('Sign out')}</Text></Pressable>;

  return <Screen><View style={s.card}>
    <View style={s.cover}>
      <View style={[s.bubble, { width: 150, height: 150, right: -40, top: -60 }]} />
      <View style={[s.bubble, { width: 80, height: 80, left: 70, bottom: -40 }]} />
      <Ionicons name="sparkles" size={20} color="#FFE98A" style={{ position: 'absolute', right: 34, bottom: 30 }} />
      <Ionicons name="heart" size={16} color="#FFC4E1" style={{ position: 'absolute', left: 36, bottom: 26, transform: [{ rotate: '-15deg' }] }} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} style={({ pressed }) => [s.back, pressed && s.dialogPressed]}><Ionicons name="chevron-back" size={22} color="#FFFFFF" /></Pressable>
      <Text accessibilityRole="header" style={s.title}>{t('Your profile')}</Text>
    </View>
    <View style={s.body}>
      {auth.restoring ? <ActivityIndicator color={colors.green} style={s.loading} /> : <>
        {user && <>
          <View style={s.photo}><View style={s.photoRing} /><ProfileAvatar userId={user.id} name={user.name} size={92} backgroundColor={isDarkTheme() ? '#3B2B58' : '#EDE2FF'} /></View>
          <View style={s.details}><Text style={s.name}>{user.name}</Text><View style={s.emailPill}><Ionicons name="mail-outline" size={15} color={colors.green} /><Text style={s.email}>{user.email}</Text></View></View>
        </>}
        {switchButton}{signOutButton}
      </>}
    {!!error && <Text accessibilityRole="alert" style={[s.signOut, { textAlign: 'center' }]}>{error}</Text>}
    </View>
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
  // The same card as Seller Studio's Profile (seller/app/cute-pages.css): a gradient banner, a round photo over its edge.
  card: { width: '100%', maxWidth: 640, alignSelf: 'center', overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 30, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
  cover: { height: 132, overflow: 'hidden', backgroundColor: '#6534DC', backgroundImage: gradients.primary },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
  back: { position: 'absolute', left: 14, top: 14, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  title: { marginTop: 20, paddingHorizontal: 60, textAlign: 'center', fontSize: 20, lineHeight: 28, fontWeight: '700', color: '#FFFFFF' },
  body: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 20, gap: 14 },
  loading: { paddingVertical: 30 },
  photo: { alignItems: 'center', marginTop: -66 },
  photoRing: { position: 'absolute', top: -5, alignSelf: 'center', width: 102, height: 102, borderRadius: 51, backgroundColor: colors.surface, boxShadow: '0 12px 22px -12px rgba(101,52,220,0.7)' },
  details: { alignItems: 'center', gap: 8, marginBottom: 8 },
  name: { fontSize: 21, lineHeight: 28, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  emailPill: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.soft },
  email: { flexShrink: 1, fontSize: 14, color: colors.muted },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: colors.dangerSoft, paddingHorizontal: 14 },
  switch: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, paddingHorizontal: 14, boxShadow: '0 14px 26px -14px rgba(214,58,189,0.8)' },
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
  dialogDanger: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerFill },
  dialogDangerText: { fontSize: 16, fontWeight: '600', color: 'white' },
  dialogCancel: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  dialogCancelText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  dialogPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
}));
