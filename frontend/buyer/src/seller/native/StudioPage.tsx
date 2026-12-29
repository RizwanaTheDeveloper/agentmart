// Loads the seller's records, then draws a page inside the bars. Every web-free Seller route uses it.
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppPrefs } from '../../app-preferences';
import { isDarkTheme } from '../../theme';
import type { WorkspaceData } from '../../../../seller/lib/model';
import StudioShell from './StudioShell';
import { useSellerWorkspace, type Perform } from './useSellerWorkspace';

export type Page = { data: WorkspaceData; origin: string; theme: 'light' | 'dark'; language: string; currency: string; perform: Perform; reload: () => void };

// 'full' hides the bars, for a view that takes the whole screen.
export default function StudioPage({ page, full, children }: { page: string; full?: boolean; children: (props: Page) => ReactNode }) {
  const insets = useSafeAreaInsets();
  const { data, error, origin, retry, perform } = useSellerWorkspace();
  const theme = isDarkTheme() ? 'dark' : 'light';
  const { language, currency } = getAppPrefs();
  if (!data) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
    {error ? <><Text accessibilityRole="alert" style={{ color: theme === 'dark' ? '#F5EFFA' : '#2E2945', textAlign: 'center' }}>{error}</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: '#6534DC', fontWeight: '700' }}>Retry</Text></Pressable></>
      : <ActivityIndicator size="large" color="#6534DC" />}
  </View>;
  const props = { data, origin, theme, language, currency, perform, reload: retry } as const;
  // The page keeps its place in the tree either way, so going full screen does not reset it.
  return <StudioShell data={data} origin={origin} theme={theme} page={page} full={full} top={insets.top}>{children(props)}</StudioShell>;
}
