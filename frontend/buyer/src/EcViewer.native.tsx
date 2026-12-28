// The official state EC search shown inside the app. The buyer signs in and fills in the government page themselves:
// the app adds nothing to the page and reads nothing from it.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { AppText as Text } from './AppText';
import { t } from './i18n';
import { colors, themed } from './theme';
import type { EcSite } from './EcViewer';

export type { EcSite };
export const canShowEcInApp = true;

export default function EcViewer({ site, onClose }: { site: EcSite | null; onClose: () => void }) {
  const web = useRef<WebView<object>>(null);
  const [canGoBack, setCanGoBack] = useState(false), [failed, setFailed] = useState(false);
  const close = () => { setCanGoBack(false); setFailed(false); onClose(); };
  // The phone's back button goes back a page on the government site first, and closes it from the first page.
  const back = () => { if (canGoBack && !failed) web.current?.goBack(); else close(); };

  return <Modal visible={!!site} animationType="slide" onRequestClose={back}>
    <SafeAreaProvider><KeyboardProvider><SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={s.screen}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={close} style={s.button}><Ionicons name="close" size={24} color={colors.ink} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={s.title}>{site ? t(site.state) : ''}</Text>
          <Text numberOfLines={1} style={s.address}>{site ? new URL(site.url).hostname : ''}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Open in browser')} onPress={() => { if (site) void Linking.openURL(site.url); }} style={s.button}><Ionicons name="open-outline" size={22} color={colors.ink} /></Pressable>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" automaticOffset>
        {site && !failed && <WebView<object>
          ref={web}
          source={{ uri: site.url }}
          originWhitelist={['https://*']}
          setSupportMultipleWindows={false}
          startInLoadingState
          renderLoading={() => <View style={s.center}><ActivityIndicator size="large" color={colors.green} /></View>}
          onNavigationStateChange={state => setCanGoBack(state.canGoBack)}
          onError={() => setFailed(true)}
        />}
        {failed && <View style={s.center}>
          <Text accessibilityRole="alert" style={s.message}>{t('The government website could not be opened here. Try opening it in your browser.')}</Text>
          <Pressable accessibilityRole="button" onPress={() => { if (site) void Linking.openURL(site.url); }} style={s.retry}><Text style={s.retryText}>{t('Open in browser')}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setFailed(false)} style={s.again}><Text style={s.againText}>{t('Try again')}</Text></Pressable>
        </View>}
      </KeyboardAvoidingView>
    </SafeAreaView></KeyboardProvider></SafeAreaProvider>
  </Modal>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.line },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  address: { color: colors.muted, fontSize: 12 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.surface },
  message: { color: colors.ink, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  retry: { minHeight: 46, paddingHorizontal: 22, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.green },
  retryText: { color: 'white', fontSize: 15, fontWeight: '700' },
  again: { minHeight: 40, justifyContent: 'center' },
  againText: { color: colors.green, fontSize: 15, fontWeight: '700' },
}));
