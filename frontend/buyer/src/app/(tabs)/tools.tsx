import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

// Old /tools?view=... links open the page's own address.
const pages: Record<string, string> = { map: '/map', crda: '/crda', legal: '/legal-notes' };

export default function Tools() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  return <Redirect href={(pages[view || ''] || '/settings') as Href} />;
}
