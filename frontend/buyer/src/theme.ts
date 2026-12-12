import { Platform, StyleSheet } from 'react-native';
import { colors, gradients, themed } from './palette';

// Colours and light/dark state live in palette.ts (no react-native) so Seller Studio's web build can share them.
export { colors, isDarkTheme, applyPalette, gradients, themed } from './palette';
// Soft elevation used on cards and panels so they lift off the page without heavy borders.
const lift = { boxShadow: '0 2px 8px rgba(104,68,132,0.055)' } as const;
const systemFont = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
export const fonts = { regular: systemFont, semibold: systemFont, bold: systemFont, heading: systemFont, headingBold: systemFont };
export const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  content: { padding: 24, paddingBottom: 36, gap: 24, width: '100%', maxWidth: 1280, alignSelf: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { color: colors.green, fontSize: 27, fontWeight: '800', letterSpacing: -1 },
  eyebrow: { fontSize: 12, letterSpacing: 1.5, fontWeight: '700', color: colors.green },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6, color: colors.ink },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  heading: { fontSize: 18, fontWeight: '700', color: colors.ink },
  preview: { backgroundColor: colors.soft, borderRadius: 10, padding: 13, flexDirection: 'row', gap: 9, alignItems: 'flex-start' },
  previewText: { flex: 1, fontSize: 13, color: colors.muted, lineHeight: 19 },
  hero: { backgroundColor: colors.deep, padding: 24, borderRadius: 24, gap: 14, overflow: 'hidden' },
  heroTitle: { color: colors.deep, fontSize: 30, lineHeight: 37, fontWeight: '800', letterSpacing: -0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: colors.surface, justifyContent: 'center' },
  chipActive: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderColor: colors.green },
  chipText: { fontSize: 14, color: colors.green },
  chipTextActive: { color: 'white', fontWeight: '600' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line, ...lift },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.ink, minHeight: 48, paddingVertical: 12 },
  filterLabel: { fontSize: 14, fontWeight: '600', color: colors.muted, marginBottom: 8 },
  filterRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, ...lift },
  art: { width: '100%', aspectRatio: 16 / 10, backgroundColor: colors.sage, overflow: 'hidden' },
  eyebrowSmall: { flex: 1, fontSize: 11, letterSpacing: 0.8, fontWeight: '700', color: colors.green },
  heartInline: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  cardBadge: { position: 'absolute', left: 12, top: 12, backgroundColor: '#fffffff0', padding: 7, borderRadius: 6 },
  badgeText: { color: colors.green, fontSize: 12, fontWeight: '600' },
  heart: { position: 'absolute', right: 8, top: 8, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  cardBody: { padding: 14, gap: 10 },
  location: { fontSize: 13, color: colors.muted, flexShrink: 1 },
  cardTitle: { fontSize: 16, lineHeight: 23, fontWeight: '600', color: colors.ink },
  facts: { fontSize: 13, color: colors.muted },
  price: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5, color: colors.green },
  divider: { height: 1, backgroundColor: colors.line },
  textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 5 },
  textButtonText: { color: colors.green, fontSize: 14, fontWeight: '600' },
  primary: { borderRadius: 13, backgroundColor: colors.green, backgroundImage: gradients.primary, minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(104,68,132,0.10)' },
  primaryText: { color: 'white', fontWeight: '600', fontSize: 15, letterSpacing: 0.2 },
  disabled: { opacity: 0.5 },
  empty: { backgroundColor: colors.surface, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: colors.line, alignItems: 'center', gap: 14 },
  panel: { padding: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, gap: 12, ...lift },
  message: { minHeight: 120, fontFamily: fonts.regular, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 14, fontSize: 16, lineHeight: 23, color: colors.ink, backgroundColor: colors.surface, textAlignVertical: 'top' },
  compareColumn: { width: 255, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.surface, overflow: 'hidden' },
  comparisonValue: { borderTopWidth: 1, borderColor: colors.line, padding: 15, minHeight: 82, gap: 6 },
  toast: { position: 'absolute', left: 16, right: 16, bottom: 18, borderRadius: 12, backgroundColor: colors.deep, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  toastText: { flex: 1, color: 'white', lineHeight: 21, fontSize: 14 },
}));
