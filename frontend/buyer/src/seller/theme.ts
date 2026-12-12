import { StyleSheet } from 'react-native';
import { colors, gradients, themed } from '../palette';

export const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  toolbar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', paddingHorizontal: 14, paddingVertical: 8, gap: 10, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  brand: { flex: 1, minWidth: 120, color: colors.ink, fontSize: 18, fontWeight: '700' },
  button: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  buttonText: { color: colors.green, fontSize: 14, fontWeight: '600' },
  preview: { padding: 10, backgroundColor: colors.sage },
  previewText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  content: { flex: 1, position: 'relative' },
  loading: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: colors.background, backgroundImage: gradients.page },
  error: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 18 },
  title: { color: colors.ink, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  text: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' },
}));
