import { gradients } from '../palette';
import { PageLogo } from '../BrandLogo';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { colors, fonts, isDarkTheme, themed } from '../theme';
import { useResponsive } from '../responsive';
import { useBuyer } from '../state';
import { useAuth } from './AuthProvider';
import { authClient } from './client';
import { GoogleButton } from './GoogleButton';
import { confirmPhoneCode, phoneOtpAvailable, resetPhoneCode, sendPhoneCode } from './phoneOtp';
import { t } from '../i18n';


export default function AuthScreen() {
  const params = useLocalSearchParams<{ workspace?: string; mode?: string }>();
  const auth = useAuth(), buyer = useBuyer();
  const { width, pad } = useResponsive();
  const wide = width >= 1000;
  const [create, setCreate] = useState(params.mode === 'create');
  const [role, setRole] = useState<'BUYER' | 'SELLER'>(params.workspace === 'seller' ? 'SELLER' : 'BUYER');
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [phone, setPhone] = useState(''), [password, setPassword] = useState(''), [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  // Forgot password: verify the account's mobile number by SMS, then choose a new password.
  const [resetting, setResetting] = useState(false), [notice, setNotice] = useState('');
  const newPassword = create || resetting;
  // Without SMS verification (website, Expo Go) a reset cannot be proven, so only the explanation is shown.
  const resetBlocked = resetting && !phoneOtpAvailable;
  // Indian mobile numbers are 10 digits starting with 6, 7, 8 or 9 (as in Settings), so the Verify button never sends an SMS to a number that cannot receive one.
  const phoneOk = /^[6-9][0-9]{9}$/.test(phone.replace(/[\s\-().+]/g, ''));
  // Mobile-number OTP (installed app with Firebase only): send a code, type it, and the number is proven before sign-up.
  const [otpSent, setOtpSent] = useState(false), [code, setCode] = useState(''), [proof, setProof] = useState(''), [otpBusy, setOtpBusy] = useState(false), [resendIn, setResendIn] = useState(0);
  const stopAutoVerify = useRef<(() => void) | null>(null);
  const needOtp = (create || resetting) && phoneOtpAvailable, phoneVerified = !needOtp || !!proof;
  useEffect(() => { if (resendIn <= 0) return; const timer = setTimeout(() => setResendIn(value => value - 1), 1000); return () => clearTimeout(timer); }, [resendIn]);
  useEffect(() => () => stopAutoVerify.current?.(), []);
  function changePhone(value: string) { setPhone(value.replace(/\D/g, '').slice(0, 10)); if (otpSent || proof) { stopAutoVerify.current?.(); stopAutoVerify.current = null; resetPhoneCode(); setOtpSent(false); setCode(''); setProof(''); } }
  async function sendOtp() {
    if (!phoneOtpAvailable || otpBusy || !phoneOk || resendIn > 0) return;
    setOtpBusy(true); setError('');
    try {
      stopAutoVerify.current?.();
      stopAutoVerify.current = await sendPhoneCode(phone, verified => { setProof(verified); setCode(''); });
      setOtpSent(true); setResendIn(30);
    } catch (e) { setError((e as Error).message); }
    finally { setOtpBusy(false); }
  }
  async function verifyOtp() {
    if (otpBusy || code.length !== 6) return;
    setOtpBusy(true); setError('');
    try { setProof(await confirmPhoneCode(code)); stopAutoVerify.current?.(); stopAutoVerify.current = null; }
    catch (e) { setError((e as Error).message); }
    finally { setOtpBusy(false); }
  }
  // Say what is missing instead of leaving the Create account button silently greyed out.
  const hints = resetting ? [!phoneOk && t('Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.'), phoneOk && !phoneVerified && t('Verify your mobile number with the OTP'), password.length < 10 && t('Password needs at least 10 characters ({count}/10)', { count: password.length }), password.length >= 10 && confirm !== password && t('Passwords do not match')].filter(Boolean) as string[] : create ? [!name.trim() && t('Enter your name'), !email.includes('@') && t('Enter a valid email address'), !phoneOk && t('Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.'), phoneOk && !phoneVerified && t('Verify your mobile number with the OTP'), password.length < 10 && t('Password needs at least 10 characters ({count}/10)', { count: password.length }), password.length >= 10 && confirm !== password && t('Passwords do not match')].filter(Boolean) as string[] : [];
  // Sign in stays tappable once the page has loaded: empty fields are reported on press (see submit), so browser autofill never leaves it greyed out.
  const disabled = resetting ? busy || !phoneOtpAvailable || !phoneOk || !proof || password.length < 10 || confirm !== password : create ? busy || auth.restoring || !name.trim() || !email.includes('@') || !phoneOk || !phoneVerified || password.length < 10 || confirm !== password : busy || auth.restoring;

  const openWorkspace = useCallback((next: 'BUYER' | 'SELLER') => {
    if (next === 'SELLER') router.replace('/seller');
    else { buyer.browse(true); router.replace('/discover'); }
  }, [buyer]);
  function switchRole(next: 'BUYER' | 'SELLER') {
    setRole(next); setCreate(false); setResetting(false); setError(''); setNotice('');
    // Keep the address in step with the workspace, e.g. /login?workspace=seller&mode=login for seller sign-in.
    router.replace({ pathname: '/login', params: { workspace: next === 'SELLER' ? 'seller' : 'buyer' } });
  }
  function switchMode() { setCreate(value => !value); setPassword(''); setConfirm(''); setError(''); setNotice(''); changePhone(''); }
  function toggleReset(next: boolean) {
    setResetting(next); setCreate(false); setPassword(''); setConfirm(''); setError(''); setNotice('');
    // Start the reset with the mobile number already typed into the sign-in field, if there is one.
    changePhone(next && !email.includes('@') ? email : '');
  }

  async function reset() {
    if (disabled) return;
    setBusy(true); setError('');
    try {
      await authClient.resetPassword(proof, password);
      const number = phone;
      setResetting(false); setPassword(''); setConfirm(''); changePhone(''); setEmail(number);
      setNotice(t('Password changed. Sign in with your new password.'));
    }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function submit() {
    if (resetting) return reset();
    if (disabled) return;
    if (!create && (!email.trim() || !password)) { setError(t('Enter your email or mobile number and your password.')); return; }
    setBusy(true); setError('');
    try {
      // The selected tab must match the account type, so a buyer cannot sign in on the Seller tab.
      const session = await auth.signIn(create, { name, email, phone, ...(needOtp ? { phoneProof: proof } : {}), password, role });
      setPassword(''); setConfirm(''); openWorkspace(session.user.role);
    }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function signOut() {
    if (busy) return;
    setBusy(true); setError('');
    try { await auth.signOut(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const user = auth.session?.user;
  // Already signed in: go straight to the workspace instead of showing the Welcome back page every time. Sign out lives on the Profile tab.
  useEffect(() => { if (user && !auth.restoring && !busy) openWorkspace(user.role); }, [user, auth.restoring, busy, openWorkspace]);
  const [viewH, setViewH] = useState(0);
  const [contentH, setContentH] = useState(0);
  // While the saved sign-in is restored, or while a signed-in user is being sent on, show a blank screen so the sign-in and Welcome back cards never flash.
  if (auth.restoring || (user && !busy)) return <View style={[s.screen, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={colors.green} /></View>;
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={s.screen}><KeyboardAvoidingView style={s.screen} behavior="padding"><ScrollView keyboardShouldPersistTaps="handled" bounces={false} overScrollMode="never" showsVerticalScrollIndicator={false} scrollEnabled={contentH > viewH + 1} onLayout={e => setViewH(e.nativeEvent.layout.height)} onContentSizeChange={(_w, h) => setContentH(h)} contentContainerStyle={[s.content, { padding: pad }]}>
    <View style={[s.shell, { flexDirection: wide ? 'row' : 'column' }]}>
    {wide && <View style={s.story}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Ionicons name="layers-outline" size={28} color={colors.gold} /><Text style={s.storyBrand}>iSmart Realty</Text></View>
      <View style={{ gap: 24, paddingVertical: 54 }}><Text style={s.storyEyebrow}>{t('YOUR NEXT CHAPTER STARTS HERE')}</Text><Text style={s.storyTitle}>{t('A better place.')}{'\n'}{t('A brighter future.')}</Text><Text style={s.storyCopy}>{t('From finding your first home to growing your property portfolio. Bring every possibility together in one thoughtful workspace.')}</Text></View>
      <View style={s.storyFeatures}>{([{ icon: 'search-outline', title: 'Discover your space', copy: 'Homes, land and commercial properties.' }, { icon: 'git-compare-outline', title: 'Make informed choices', copy: 'Save favourites and compare the details.' }, { icon: 'business-outline', title: 'Manage with clarity', copy: 'A dedicated workspace for property owners.' }] as const).map(item => <View key={item.title} style={s.feature}><View style={s.featureIcon}><Ionicons name={item.icon} size={23} color={colors.gold} /></View><View style={{ flex: 1, gap: 5 }}><Text style={s.featureTitle}>{t(item.title)}</Text><Text style={s.featureCopy}>{t(item.copy)}</Text></View></View>)}</View>
    </View>}
    <View style={[s.formSide, { padding: wide ? 40 : 0 }]}>
    <View style={s.card}>
      <View style={{ alignSelf: 'center', marginBottom: 12 }}><PageLogo width={270} /></View>
      <Text accessibilityRole="header" style={s.title}>{user ? t('Welcome back') : resetting ? t('Reset your password') : create ? t('Create your account') : t('Welcome home.')}</Text>
      {user ? <>
        <Text style={s.subtitle}>{user.name} · {user.email}</Text>
        <Pressable accessibilityRole="button" onPress={() => openWorkspace(user.role)} style={s.primary}><Text style={s.primaryText}>{user.role === 'SELLER' ? t('Open Seller workspace') : t('Browse properties')}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()} style={s.outline}><Text style={s.outlineText}>{busy ? t('Signing out…') : t('Sign out')}</Text></Pressable>
      </> : <>
        <Text style={s.subtitle}>{auth.restoring ? t('Checking your session…') : resetting ? t('Verify the mobile number on your account, then choose a new password.') : create ? t('Use a password of at least 10 characters.') : t('Sign in to your iSmart Realty workspace.')}</Text>
        {!resetting && <View style={s.segment}>{(['BUYER', 'SELLER'] as const).map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: role === item }} aria-pressed={role === item} onPress={() => switchRole(item)} style={[s.segmentItem, role === item && s.segmentActive]}><Text style={[s.segmentText, role === item && s.segmentTextActive]}>{item === 'BUYER' ? t('Buyer') : t('Seller')}</Text></Pressable>)}</View>}
        {create && <TextInput accessibilityLabel={t('Your name')} placeholder={t('Your name')} placeholderTextColor={colors.muted} value={name} onChangeText={setName} autoComplete="name" maxLength={100} editable={!busy} style={s.field} />}
        {!resetting && <TextInput accessibilityLabel={create ? t('Email') : t('Email or mobile number')} placeholder={create ? t('Email') : t('Email or mobile number')} placeholderTextColor={colors.muted} value={email} onChangeText={setEmail} autoComplete={create ? 'email' : 'username'} autoCapitalize="none" autoCorrect={false} keyboardType={create ? 'email-address' : 'default'} maxLength={254} editable={!busy} style={s.field} />}
        {newPassword && !resetBlocked && <View style={s.phoneRow}>
          <TextInput accessibilityLabel={t('Mobile number')} placeholder={t('Mobile number')} placeholderTextColor={colors.muted} value={phone} onChangeText={changePhone} autoComplete="tel" keyboardType="number-pad" maxLength={10} editable={!busy && !otpBusy} style={[s.field, s.phoneInput]} />
          {(proof
            ? <View accessibilityLabel={t('Mobile number verified')} style={s.phoneVerified}><Ionicons name="checkmark-circle" size={22} color={colors.green} /></View>
            : !otpSent && <Pressable accessibilityRole="button" accessibilityState={{ disabled: !phoneOtpAvailable || otpBusy || !phoneOk }} disabled={!phoneOtpAvailable || otpBusy || !phoneOk} onPress={() => void sendOtp()} style={[s.phoneVerify, (!phoneOtpAvailable || otpBusy || !phoneOk) && s.disabled]}><Text style={s.primaryText}>{otpBusy ? t('Sending…') : t('Verify')}</Text></Pressable>)}
        </View>}
        {resetting && !phoneOtpAvailable && <Text accessibilityLiveRegion="polite" style={s.otpNote}>{t(Platform.OS === 'web' ? 'Password reset uses SMS verification, which is available in the installed iSmart Realty app. Open the app to reset your password.' : 'SMS verification is unavailable in this version. Install the latest iSmart Realty app to reset your password.')}</Text>}
        {create && !phoneOtpAvailable && <Text accessibilityLiveRegion="polite" style={s.otpNote}>{t(Platform.OS === 'web' ? 'SMS verification is available in the latest installed iSmart Realty app. Open the app to verify your mobile number.' : 'SMS verification is unavailable in this version. Install the latest iSmart Realty app to verify your mobile number.')}</Text>}
        {needOtp && phoneOk && (proof
          ? <View style={s.verified}><Ionicons name="checkmark-circle" size={20} color={colors.green} /><Text style={s.verifiedText}>{t('Mobile number verified')}</Text></View>
          : otpSent && <View style={s.otpBox}>
            {otpSent && <TextInput accessibilityLabel={t('6-digit code')} placeholder={t('6-digit code')} placeholderTextColor={colors.muted} value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))} autoComplete="sms-otp" textContentType="oneTimeCode" keyboardType="number-pad" maxLength={6} editable={!otpBusy} onSubmitEditing={() => void verifyOtp()} style={s.field} />}
            {otpSent && <Text style={s.otpNote}>{t('We sent a code by SMS to +91 {phone}.', { phone })}</Text>}
            <View style={s.otpRow}>
              {otpSent && <Pressable accessibilityRole="button" disabled={otpBusy || code.length !== 6} onPress={() => void verifyOtp()} style={[s.otpPrimary, (otpBusy || code.length !== 6) && s.disabled]}><Text style={s.primaryText}>{otpBusy ? t('Please wait…') : t('Verify')}</Text></Pressable>}
              <Pressable accessibilityRole="button" disabled={otpBusy || resendIn > 0} onPress={() => void sendOtp()} style={[s.otpOutline, (otpBusy || resendIn > 0) && s.disabled]}><Text style={s.outlineText}>{resendIn > 0 ? t('Resend in {seconds}s', { seconds: resendIn }) : t('Resend code')}</Text></Pressable>
            </View>
          </View>)}
        {!resetBlocked && <View style={s.passwordRow}>
          <TextInput accessibilityLabel={resetting ? t('New password') : t('Password')} placeholder={resetting ? t('New password') : t('Password')} placeholderTextColor={colors.muted} value={password} onChangeText={setPassword} autoComplete={newPassword ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect={false} secureTextEntry={!show} maxLength={128} editable={!busy} onSubmitEditing={() => { if (!newPassword) void submit(); }} style={s.passwordInput} />
          <Pressable accessibilityRole="button" accessibilityLabel={show ? t('Hide password') : t('Show password')} onPress={() => setShow(value => !value)} style={s.showButton}><Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} /></Pressable>
        </View>}
        {!newPassword && <Pressable accessibilityRole="button" disabled={busy} onPress={() => toggleReset(true)} style={s.forgot}><Text style={s.link}>{t('Forgot password?')}</Text></Pressable>}
        {newPassword && !resetBlocked && <TextInput accessibilityLabel={t('Confirm password')} placeholder={t('Confirm password')} placeholderTextColor={colors.muted} value={confirm} onChangeText={setConfirm} autoComplete="new-password" autoCapitalize="none" autoCorrect={false} secureTextEntry={!show} maxLength={128} editable={!busy} style={s.field} />}
        {newPassword && !resetBlocked && !busy && hints.length > 0 && (resetting ? phone || password || confirm : name || email || password || confirm) && <View accessibilityLiveRegion="polite" style={s.hints}>{hints.map(hint => <Text key={hint} style={s.hint}>• {hint}</Text>)}</View>}
        {busy && create && <Text style={s.hint}>{t('Creating your account… the server may take up to a minute to wake up the first time.')}</Text>}
        {!!notice && !error && <View accessibilityLiveRegion="polite" style={s.verified}><Ionicons name="checkmark-circle" size={20} color={colors.green} /><Text style={[s.verifiedText, { flex: 1 }]}>{notice}</Text></View>}
        {!!(error || auth.connectionError) && <Text accessibilityRole="alert" style={s.error}>{error || auth.connectionError}</Text>}
        {!resetBlocked && <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={() => void submit()} style={[s.primary, disabled && s.disabled]}><Text style={s.primaryText}>{busy ? t('Please wait…') : resetting ? t('Reset password') : create ? t('Create account') : t('Sign In')}</Text></Pressable>}
        {resetting ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => toggleReset(false)} style={s.outline}><Text style={s.outlineText}>{t('Back to sign in')}</Text></Pressable> : <>
        <GoogleButton role={role} disabled={busy || auth.restoring} onError={setError} onDone={user => { setError(''); openWorkspace(user.role); }} />
        <View style={s.dividerRow}><View style={s.line} /><Text style={s.dividerText}>{create ? t('Already registered?') : t('New to iSmart Realty?')}</Text><View style={s.line} /></View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={switchMode} style={s.outline}><Text style={s.outlineText}>{create ? t('Sign in instead') : t('Create an account')}</Text></Pressable>
        </>}
      </>}
    </View>
    <Text style={s.footer}>{t('One workspace. Every property connected.')}</Text>
    </View></View>
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  shell: { width: '100%', maxWidth: 1180, overflow: 'hidden', borderRadius: 32 },
  formSide: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, minWidth: 0 },
  story: { flex: 1, padding: 44, backgroundColor: colors.deep, borderRadius: 32, justifyContent: 'space-between' },
  storyBrand: { color: 'white', fontSize: 25, fontFamily: fonts.heading, letterSpacing: -0.8 },
  storyEyebrow: { color: colors.gold, fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  storyTitle: { color: 'white', fontFamily: fonts.headingBold, fontSize: 44, lineHeight: 55, letterSpacing: -1.8 },
  storyCopy: { color: colors.peach, fontSize: 16, lineHeight: 27 },
  storyFeatures: { gap: 26 },
  feature: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  featureIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.hover, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { color: 'white', fontSize: 15, fontWeight: '600' },
  featureCopy: { color: colors.peach, fontSize: 13, lineHeight: 20 },
  storyFoot: { color: colors.peach, fontSize: 12, paddingTop: 48 },
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  content: { flexGrow: 1, padding: 20, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 440, padding: 24, gap: 14, alignItems: 'stretch', borderWidth: 1, borderColor: colors.line, borderRadius: 24, backgroundColor: colors.surface, boxShadow: '0 12px 48px rgba(32,50,55,0.06)' },
  logo: { alignSelf: 'center', width: 96, height: 87, resizeMode: 'contain' },
  brand: { alignSelf: 'center', color: colors.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.8 },
  title: { textAlign: 'center', color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -1, marginTop: -4 },
  subtitle: { textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22, marginBottom: 6 },
  segment: { flexDirection: 'row', padding: 5, gap: 5, borderRadius: 14, backgroundColor: colors.soft },
  segmentItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segmentActive: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  segmentText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  segmentTextActive: { color: colors.green },
  field: { minHeight: 52, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.line, borderRadius: 12, color: colors.ink, fontSize: 16, backgroundColor: colors.surface },
  passwordRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.surface },
  passwordInput: { flex: 1, minHeight: 44, paddingHorizontal: 16, color: colors.ink, fontSize: 16 },
  showButton: { minHeight: 44, minWidth: 60, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  link: { color: colors.green, fontSize: 15, fontWeight: '700' },
  forgot: { alignSelf: 'flex-end', minHeight: 32, justifyContent: 'center', marginTop: -6 },
  primary: { minHeight: 48, borderRadius: 13, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  primaryText: { color: 'white', fontSize: 16, fontWeight: '700' },
  outline: { minHeight: 52, borderRadius: 10, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  outlineText: { color: colors.green, fontSize: 15, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  line: { flex: 1, height: 1, backgroundColor: colors.line },
  dividerText: { color: colors.muted, fontSize: 14 },
  disabled: { opacity: 0.5 },
  otpBox: { gap: 10 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, phoneInput: { flex: 1 },
  phoneVerify: { minHeight: 52, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  phoneVerified: { minHeight: 52, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  otpRow: { flexDirection: 'row', gap: 10 },
  otpPrimary: { flex: 1, minHeight: 46, borderRadius: 13, backgroundColor: colors.fill, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' },
  otpOutline: { flex: 1, minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  otpNote: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  verifiedText: { color: colors.green, fontSize: 15, fontWeight: '700' },
  hints: { gap: 2, backgroundColor: colors.paleGold, borderRadius: 8, padding: 10 },
  hint: { color: isDarkTheme() ? '#F2B97A' : '#9A3412', fontSize: 13, lineHeight: 19 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  footer: { color: colors.muted, fontSize: 14, textAlign: 'center' },
}));
