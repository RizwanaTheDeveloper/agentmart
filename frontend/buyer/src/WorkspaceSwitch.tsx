import { gradients } from './palette';
import { usePathname } from 'expo-router';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from './AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BrandLockup, PageLogo } from './BrandLogo';
import { colors, themed } from './theme';

export default function WorkspaceSwitch() {
  const pathname = usePathname();
  const home = pathname === '/' || pathname === '/account';
  const { width, fontScale } = useWindowDimensions();
  const compact = width / Math.max(fontScale, 1) < 700;
  // On phones the Seller screen uses the full height; Seller Studio has its own profile menu and sign out.
  if (pathname === '/seller' && Platform.OS !== 'web') return null;
  // The single login screen carries its own branding.
  if (pathname === '/' || pathname === '/login') return null;
  // Inside the app the navigation bar carries the logo, so only the status-bar strip is drawn here. The pages opened outside
  // the tabs (Wallet, Encumbrance Certificate) have no navigation bar and get the logo under the strip.
  if (!home) return <><SafeAreaView edges={['top']} style={styles.safe}><StatusBar style="light" /></SafeAreaView>{(pathname === '/wallet' || pathname === '/ec') && <SafeAreaView edges={['left', 'right']} style={styles.pageBar}><PageLogo width={200} /></SafeAreaView>}</>;
  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}><StatusBar style="light" />
    <View style={[styles.bar, home && styles.welcomeBar, compact && styles.compactBar]}>
      <View style={[styles.home, styles.centered]}>
        <View accessibilityRole="header" accessibilityLabel="iSmart Realty" style={styles.pill}><BrandLockup width={200} /></View>
      </View>
      {home && <><Text style={[styles.breadcrumb, compact && styles.hidden]}>Your workspace  /  {pathname === '/account' ? 'Account' : 'Welcome'}</Text><Text style={styles.language}>EN</Text></>}
    </View>
  </SafeAreaView>;
}

const styles = themed(() => StyleSheet.create({
  safe: { backgroundColor: colors.fill, backgroundImage: gradients.primary, borderBottomWidth: 1, borderBottomColor: colors.green },
  pageBar: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 6, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  compactBar: { minHeight: 64, flexWrap: 'wrap', paddingHorizontal: 14, gap: 8 },
  // The exact logo, uncoloured, on a white plate so its own colours stay true on the purple bar.
  pill: { backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 8, paddingVertical: 6, overflow: 'hidden' },
  home: { minHeight: 44, justifyContent: 'center', flexShrink: 1, minWidth: 0 },
  welcomeBrand: { color: 'white' },
  welcomeBar: { minHeight: 80, justifyContent: 'center', gap: 12, paddingHorizontal: 18, backgroundColor: colors.fill },
  logo: { width: 42, height: 44, flexShrink: 0, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  language: { marginLeft: 'auto', color: 'white', fontSize: 13, fontWeight: '700' },
  centered: { flex: 1, alignItems: 'center' },
  hidden: { display: 'none' },
  tagline: { color: colors.muted, fontSize: 8, letterSpacing: 1.6, marginTop: 3 },
  breadcrumb: { color: 'rgba(255,255,255,0.85)', fontSize: 12, flexShrink: 1, marginLeft: 18 },
}));
