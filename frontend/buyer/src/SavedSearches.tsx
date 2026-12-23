import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from './AppText';
import { searchName, useSavedSearches } from './saved-searches';
import { colors, themed } from './theme';
import { t } from './i18n';

// The buyer's saved searches: each one alerts when a new matching listing is published. Switch it off to pause, or delete it.
export default function SavedSearches() {
  const { searches, error, toggle, remove, signedIn } = useSavedSearches();
  if (!signedIn) return null;
  return <View style={st.card}>
    <View style={st.head}><Ionicons name="bookmark-outline" size={18} color={colors.green} /><Text style={st.title}>{t('Saved searches')}</Text></View>
    {!searches.length ? <Text style={st.empty}>{t('Searches with a city are saved automatically when you browse Discover, and you are alerted about new matches.')}</Text> : searches.map(s => <View key={s.id} style={st.row}>
      <Text numberOfLines={2} style={[st.name, !s.enabled && { opacity: 0.5 }]}>{searchName(s)}</Text>
      <Switch accessibilityLabel={t('Alerts for this search')} value={s.enabled} onValueChange={on => void toggle(s.id, on)} trackColor={{ true: colors.green }} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('Delete saved search')} hitSlop={8} onPress={() => void remove(s.id)} style={st.delete}><Ionicons name="trash-outline" size={19} color={colors.muted} /></Pressable>
    </View>)}
    {!!error && <Text style={st.error}>{t(error)}</Text>}
  </View>;
}

const st = themed(() => StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 14, gap: 10, marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  empty: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  name: { flex: 1, color: colors.ink, fontSize: 14 },
  delete: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  error: { color: colors.danger, fontSize: 12 },
}));
