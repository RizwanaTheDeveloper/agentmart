import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from './AppText';
import { authClient } from './auth/client';
import { t } from './i18n';
import { colors, themed } from './theme';

// Settings → Change password. The account service checks the current password, saves the new one and signs out
// every other device; this device stays signed in.
export default function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false);
  const short = next.length > 0 && next.length < 10, mismatch = confirm.length > 0 && confirm !== next, same = next.length > 0 && next === current;
  const ready = !!current && next.length >= 10 && next.length <= 128 && confirm === next && !same;

  async function save() {
    if (busy || !ready) return;
    setBusy(true); setError('');
    try { await authClient.changePassword(current, next); setCurrent(''); setNext(''); setConfirm(''); setDone(true); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  if (done) return <View style={s.done}>
    <View style={s.doneIcon}><Ionicons name="checkmark" size={30} color={colors.green} /></View>
    <Text accessibilityRole="header" style={s.doneTitle}>{t('Password changed')}</Text>
    <Text style={s.hint}>{t('Use your new password the next time you sign in. Other devices signed in to your account have been signed out.')}</Text>
    <Pressable accessibilityRole="button" onPress={onDone} style={({ pressed }) => [s.save, { alignSelf: 'stretch' }, pressed && s.pressed]}><Text style={s.saveText}>{t('Done')}</Text></Pressable>
  </View>;

  const field = (label: string, value: string, set: (value: string) => void, autoComplete: 'current-password' | 'new-password', message?: string) => <View style={{ gap: 6 }}>
    <Text style={s.label}>{t(label)}</Text>
    <TextInput accessibilityLabel={t(label)} value={value} onChangeText={text => { set(text); setError(''); }} secureTextEntry={!show} autoComplete={autoComplete} textContentType={autoComplete === 'current-password' ? 'password' : 'newPassword'} autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy} style={[s.input, !!message && { borderColor: colors.danger }]} />
    {!!message && <Text style={s.error}>{t(message)}</Text>}
  </View>;

  return <View style={s.form}>
    <Text style={s.hint}>{t('Enter your current password, then choose a new one of at least 10 characters. Other devices signed in to your account will be signed out.')}</Text>
    {field('Current password', current, setCurrent, 'current-password')}
    {field('New password', next, setNext, 'new-password', short ? 'Use at least 10 characters.' : same ? 'Choose a password different from your current one.' : undefined)}
    {field('Confirm new password', confirm, setConfirm, 'new-password', mismatch ? 'The passwords do not match.' : undefined)}
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: show }} onPress={() => setShow(!show)} style={s.show} hitSlop={6}>
      <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.green} /><Text style={s.showText}>{show ? t('Hide passwords') : t('Show passwords')}</Text>
    </Pressable>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !ready }} disabled={busy || !ready} onPress={() => void save()} style={({ pressed }) => [s.save, (busy || !ready) && s.disabled, pressed && s.pressed]}>
      {busy ? <ActivityIndicator color="white" /> : <Text style={s.saveText}>{t('Change password')}</Text>}
    </Pressable>
  </View>;
}

const s = themed(() => StyleSheet.create({
  form: { gap: 16 },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 12, color: colors.ink, backgroundColor: colors.surface, fontSize: 16 },
  error: { color: colors.danger, fontSize: 13 },
  show: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 36 },
  showText: { color: colors.green, fontSize: 14, fontWeight: '600' },
  save: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  saveText: { color: 'white', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  done: { alignItems: 'center', gap: 14, paddingTop: 24 },
  doneIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sage },
  doneTitle: { fontSize: 20, fontWeight: '700', color: colors.ink },
}));
