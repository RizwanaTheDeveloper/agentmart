import { gradients } from './palette';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppText as Text } from './AppText';
import { useAuth } from './auth/AuthProvider';
import { authClient } from './auth/client';
import { confirmPhoneCode, phoneOtpAvailable, resetPhoneCode, sendPhoneCode } from './auth/phoneOtp';
import { colors, themed } from './theme';
import { t } from './i18n';

// The buyer's own mobile number. It is sent with each enquiry so the seller can call back.
// In the installed app a new number is proven with an SMS OTP (Verify, beside the field) before it is saved.
export default function MobileNumberForm() {
  const auth = useAuth(), saved = auth.session?.user.phone || '';
  const [phone, setPhone] = useState(saved), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [otpSent, setOtpSent] = useState(false), [code, setCode] = useState(''), [resendIn, setResendIn] = useState(0);
  const stopAutoVerify = useRef<(() => void) | null>(null);
  const [previousSaved, setPreviousSaved] = useState(saved);
  if (saved !== previousSaved) { setPreviousSaved(saved); setPhone(saved); }
  const valid = /^[6-9][0-9]{9}$/.test(phone), changed = phone !== saved;
  useEffect(() => { if (resendIn <= 0) return; const timer = setTimeout(() => setResendIn(value => value - 1), 1000); return () => clearTimeout(timer); }, [resendIn]);
  useEffect(() => () => stopAutoVerify.current?.(), []);

  function stopOtp() { stopAutoVerify.current?.(); stopAutoVerify.current = null; resetPhoneCode(); setOtpSent(false); setCode(''); }
  function changePhone(value: string) { setPhone(value.replace(/\D/g, '').slice(0, 10)); setMessage(''); setError(''); if (otpSent) stopOtp(); }

  async function save(phoneProof?: string) {
    setBusy(true); setError(''); setMessage('');
    try {
      await authClient.api('me', 'PATCH', phoneProof ? { phone, phoneProof } : { phone });
      stopOtp();
      await auth.refresh();
      setMessage(phoneProof ? t('Mobile number verified and saved. Sellers will see it when you send an enquiry.') : t('Mobile number saved. Sellers will see it when you send an enquiry.'));
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  async function sendOtp() {
    if (busy || !valid || !changed || resendIn > 0) return;
    setBusy(true); setError(''); setMessage('');
    try {
      stopAutoVerify.current?.();
      // Some Android phones confirm the number without a code; save straight away when that happens.
      stopAutoVerify.current = await sendPhoneCode(phone, proof => void save(proof));
      setOtpSent(true); setResendIn(30);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  async function verifyCode() {
    if (busy || code.length !== 6) return;
    setBusy(true); setError('');
    let proof = '';
    try { proof = await confirmPhoneCode(code); }
    catch (cause) { setError((cause as Error).message); setBusy(false); return; }
    setBusy(false);
    await save(proof);
  }

  const canStart = valid && changed && !busy;
  return <View style={s.form}>
    <Text accessibilityRole="header" style={s.heading}>{t('Mobile number')}</Text>
    <View style={s.row}>
      <TextInput accessibilityLabel={t('Mobile number')} placeholder={t('10-digit mobile number')} placeholderTextColor={colors.muted} value={phone} onChangeText={changePhone} keyboardType="number-pad" autoComplete="tel" maxLength={10} editable={!busy} style={[s.input, s.rowInput]} />
      {phoneOtpAvailable && (!changed && saved
        ? <View accessibilityLabel={t('Saved')} style={s.savedTag}><Ionicons name="checkmark-circle" size={18} color={colors.green} /></View>
        : <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canStart || otpSent }} disabled={!canStart || otpSent} onPress={() => void sendOtp()} style={[s.verify, (!canStart || otpSent) && s.disabled]}><Text style={s.saveText}>{busy && !otpSent ? t('Sending…') : t('Verify')}</Text></Pressable>)}
    </View>
    {!!phone && !valid && <Text style={s.error}>{t('Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.')}</Text>}
    {phoneOtpAvailable
      ? otpSent && <>
        <Text style={s.note}>{t('We sent a code by SMS to +91 {phone}.', { phone })}</Text>
        <View style={s.row}>
          <TextInput accessibilityLabel={t('6-digit code')} placeholder={t('6-digit code')} placeholderTextColor={colors.muted} value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))} autoComplete="sms-otp" textContentType="oneTimeCode" keyboardType="number-pad" maxLength={6} editable={!busy} onSubmitEditing={() => void verifyCode()} style={[s.input, s.rowInput]} />
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || code.length !== 6 }} disabled={busy || code.length !== 6} onPress={() => void verifyCode()} style={[s.verify, (busy || code.length !== 6) && s.disabled]}><Text style={s.saveText}>{busy ? t('Please wait…') : t('Confirm')}</Text></Pressable>
        </View>
        <Pressable accessibilityRole="button" disabled={busy || resendIn > 0} onPress={() => void sendOtp()} style={(busy || resendIn > 0) && s.disabled}><Text style={s.link}>{resendIn > 0 ? t('Resend in {seconds}s', { seconds: resendIn }) : t('Resend code')}</Text></Pressable>
      </>
      : <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canStart }} disabled={!canStart} onPress={() => void save()} style={[s.save, !canStart && s.disabled]}><Text style={s.saveText}>{busy ? t('Saving…') : saved ? t('Update mobile number') : t('Save mobile number')}</Text></Pressable>}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.note}>{message}</Text>}{!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  form: { gap: 4 }, heading: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.green, paddingLeft: 6 }, note: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  input: { minHeight: 54, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: 'rgba(101,52,220,0.1)', boxShadow: '0 10px 26px -18px rgba(101,52,220,0.55)', fontSize: 15, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, rowInput: { flex: 1 },
  verify: { backgroundColor: colors.green, backgroundImage: gradients.primary, minHeight: 54, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  savedTag: { minHeight: 48, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  save: { backgroundColor: colors.green, backgroundImage: gradients.primary, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 18, marginTop: 6 }, saveText: { color: 'white', fontWeight: '600' }, error: { color: colors.danger },
  link: { color: colors.green, fontWeight: '600' }, disabled: { opacity: 0.5 },
}));
