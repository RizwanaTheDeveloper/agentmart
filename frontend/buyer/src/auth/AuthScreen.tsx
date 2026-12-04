import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { colors } from '../theme';
import { useBuyer } from '../state';
import { useAuth } from './AuthProvider';
import { GoogleButton } from './GoogleButton';

const blue = '#2459E0';

export default function AuthScreen() {
  const params = useLocalSearchParams<{ workspace?: string; mode?: string }>();
  const auth = useAuth(), buyer = useBuyer();
  const [create, setCreate] = useState(params.mode === 'create');
  const [role, setRole] = useState<'BUYER' | 'SELLER'>(params.workspace === 'seller' ? 'SELLER' : 'BUYER');
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [phone, setPhone] = useState(''), [password, setPassword] = useState(''), [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const phoneOk = phone.trim() === '' || /^[0-9]{10,15}$/.test(phone.replace(/[\s\-().+]/g, ''));
  // Say what is missing instead of leaving the Create account button silently greyed out.
  const hints = create ? [!name.trim() && 'Enter your name', !email.includes('@') && 'Enter a valid email address', !phoneOk && 'Mobile number must be 10 to 15 digits', password.length < 12 && `Password needs at least 12 characters (${password.length}/12)`, password.length >= 12 && confirm !== password && 'Passwords do not match'].filter(Boolean) as string[] : [];
  const disabled = busy || auth.restoring || !email.trim() || !password || (create && (!name.trim() || !email.includes('@') || (phone.trim() !== '' && !/^[0-9]{10,15}$/.test(phone.replace(/[\s\-().+]/g, ''))) || password.length < 12 || confirm !== password));

  function openWorkspace(next: 'BUYER' | 'SELLER') {
    if (next === 'SELLER') router.replace('/seller');
    else { buyer.browse(true); router.replace('/discover'); }
  }
  function switchRole(next: 'BUYER' | 'SELLER') { setRole(next); setCreate(false); setError(''); }
  function switchMode() { setCreate(value => !value); setPassword(''); setConfirm(''); setError(''); }

  async function submit() {
    if (disabled) return;
    setBusy(true); setError('');
    try {
      // The selected tab must match the account type, so a buyer cannot sign in on the Seller tab.
      const session = await auth.signIn(create, { name, email, phone, password, role });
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
  const [viewH, setViewH] = useState(0);
  const [contentH, setContentH] = useState(0);
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={s.screen}><KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" bounces={false} overScrollMode="never" showsVerticalScrollIndicator={false} scrollEnabled={contentH > viewH + 1} onLayout={e => setViewH(e.nativeEvent.layout.height)} onContentSizeChange={(_w, h) => setContentH(h)} contentContainerStyle={s.content}>
    <View style={s.card}>
      <Image source={require('../../assets/icon.png')} accessibilityLabel="AgentMart logo" style={s.logo} />
      <Text style={s.brand}>AgentMart</Text>
      {(user || create) && <Text accessibilityRole="header" style={s.title}>{user ? 'You are signed in' : 'Create account'}</Text>}
      {user ? <>
        <Text style={s.subtitle}>{user.name} · {user.email}</Text>
        <Pressable accessibilityRole="button" onPress={() => openWorkspace(user.role)} style={s.primary}><Text style={s.primaryText}>{user.role === 'SELLER' ? 'Open Seller workspace' : 'Browse properties'}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()} style={s.outline}><Text style={s.outlineText}>{busy ? 'Signing out…' : 'Sign out'}</Text></Pressable>
      </> : <>
        <Text style={s.subtitle}>{auth.restoring ? 'Checking your session…' : create ? 'Use a password of at least 12 characters.' : 'Sign in to your AgentMart workspace.'}</Text>
        <View style={s.segment}>{(['BUYER', 'SELLER'] as const).map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: role === item }} onPress={() => switchRole(item)} style={[s.segmentItem, role === item && s.segmentActive]}><Text style={[s.segmentText, role === item && s.segmentTextActive]}>{item === 'BUYER' ? 'Buyer' : 'Seller'}</Text></Pressable>)}</View>
        {create && <TextInput accessibilityLabel="Your name" placeholder="Your name" placeholderTextColor="#6B7691" value={name} onChangeText={setName} autoComplete="name" maxLength={100} editable={!busy} style={s.field} />}
        <TextInput accessibilityLabel={create ? 'Email' : 'Email or mobile number'} placeholder={create ? 'Email' : 'Email or mobile number'} placeholderTextColor="#6B7691" value={email} onChangeText={setEmail} autoComplete={create ? 'email' : 'username'} autoCapitalize="none" autoCorrect={false} keyboardType={create ? 'email-address' : 'default'} maxLength={254} editable={!busy} style={s.field} />
        {create && <TextInput accessibilityLabel="Mobile number (optional)" placeholder="Mobile number (optional)" placeholderTextColor="#6B7691" value={phone} onChangeText={setPhone} autoComplete="tel" keyboardType="phone-pad" maxLength={20} editable={!busy} style={s.field} />}
        <View style={s.passwordRow}>
          <TextInput accessibilityLabel="Password" placeholder="Password" placeholderTextColor="#6B7691" value={password} onChangeText={setPassword} autoComplete={create ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect={false} secureTextEntry={!show} maxLength={128} editable={!busy} onSubmitEditing={() => { if (!create) void submit(); }} style={s.passwordInput} />
          <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow(value => !value)} style={s.showButton}><Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} /></Pressable>
        </View>
        {create && <TextInput accessibilityLabel="Confirm password" placeholder="Confirm password" placeholderTextColor="#6B7691" value={confirm} onChangeText={setConfirm} autoComplete="new-password" autoCapitalize="none" autoCorrect={false} secureTextEntry={!show} maxLength={128} editable={!busy} style={s.field} />}
        {create && !busy && hints.length > 0 && (name || email || password || confirm) && <View accessibilityLiveRegion="polite" style={s.hints}>{hints.map(hint => <Text key={hint} style={s.hint}>• {hint}</Text>)}</View>}
        {busy && create && <Text style={s.hint}>Creating your account… the server may take up to a minute to wake up the first time.</Text>}
        {!!(error || auth.connectionError) && <Text accessibilityRole="alert" style={s.error}>{error || auth.connectionError}</Text>}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={() => void submit()} style={[s.primary, disabled && s.disabled]}><Text style={s.primaryText}>{busy ? 'Please wait…' : create ? 'Create account' : 'Sign In'}</Text></Pressable>
        <GoogleButton role={role} disabled={busy || auth.restoring} onError={setError} onDone={user => { setError(''); openWorkspace(user.role); }} />
        <View style={s.dividerRow}><View style={s.line} /><Text style={s.dividerText}>{create ? 'Already registered?' : 'New to AgentMart?'}</Text><View style={s.line} /></View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={switchMode} style={s.outline}><Text style={s.outlineText}>{create ? 'Sign in instead' : 'Create an account'}</Text></Pressable>
      </>}
    </View>
    <Text style={s.footer}>One workspace. Every property connected.</Text>
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EAF0FB' },
  content: { flexGrow: 1, padding: 12, justifyContent: 'center', alignItems: 'center', gap: 10 },
  card: { width: '100%', maxWidth: 460, padding: 20, gap: 10, alignItems: 'stretch', borderWidth: 1, borderColor: '#E3E9F5', borderRadius: 28, backgroundColor: 'white' },
  logo: { alignSelf: 'center', width: 44, height: 44, borderRadius: 10 },
  brand: { alignSelf: 'center', color: colors.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.8 },
  title: { textAlign: 'center', color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -1, marginTop: -4 },
  subtitle: { textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22, marginBottom: 6 },
  segment: { flexDirection: 'row', padding: 5, gap: 5, borderRadius: 14, backgroundColor: '#EEF3FB' },
  segmentItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segmentActive: { backgroundColor: 'white', borderWidth: 1, borderColor: colors.line },
  segmentText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  segmentTextActive: { color: blue },
  field: { minHeight: 46, paddingHorizontal: 16, borderWidth: 1, borderColor: '#D5DDEC', borderRadius: 6, color: colors.ink, fontSize: 16, backgroundColor: 'white' },
  passwordRow: { flexDirection: 'row', alignItems: 'center', minHeight: 46, borderWidth: 1, borderColor: '#D5DDEC', borderRadius: 6, backgroundColor: 'white' },
  passwordInput: { flex: 1, minHeight: 44, paddingHorizontal: 16, color: colors.ink, fontSize: 16 },
  showButton: { minHeight: 44, minWidth: 60, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  link: { color: blue, fontSize: 15, fontWeight: '700' },
  primary: { minHeight: 48, borderRadius: 10, backgroundColor: blue, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  primaryText: { color: 'white', fontSize: 18, fontWeight: '700' },
  outline: { minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: '#D5DDEC', alignItems: 'center', justifyContent: 'center' },
  outlineText: { color: blue, fontSize: 17, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  line: { flex: 1, height: 1, backgroundColor: '#E3E9F5' },
  dividerText: { color: colors.muted, fontSize: 14 },
  disabled: { opacity: 0.5 },
  hints: { gap: 2, backgroundColor: '#FFF7ED', borderRadius: 8, padding: 10 },
  hint: { color: '#9A3412', fontSize: 13, lineHeight: 19 },
  error: { color: '#a43333', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  footer: { color: colors.muted, fontSize: 14, textAlign: 'center' },
});
