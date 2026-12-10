import { StyleSheet } from 'react-native';

// Shared with Seller Studio: charcoal, cool grey and teal accents.
const light = { green: '#16756F', deep: '#203237', hover: '#105D58', emerald: '#388D86', gold: '#A6D9D3', paleGold: '#E5F3F1', peach: '#A6D9D3', saved: '#B84560', ink: '#243238', muted: '#687980', line: '#DEE7E9', background: '#F5F8F9', surface: '#FFFFFF', sage: '#E7F3F1', soft: '#EFF7F6', danger: '#B3261E', dangerSoft: '#FBEAEA' };
// The same teal brand on dark surfaces: the green is lifted slightly so it stays readable on dark backgrounds.
const dark: typeof light = { green: '#2A9A90', deep: '#0B1416', hover: '#23867D', emerald: '#4FB0A7', gold: '#7CC7BE', paleGold: '#173235', peach: '#7CC7BE', saved: '#E07A92', ink: '#E6EEF0', muted: '#9AABB1', line: '#2A3A3E', background: '#0E1719', surface: '#162225', sage: '#1B3133', soft: '#1A2B2E', danger: '#F2867D', dangerSoft: '#3A2326' };
// One shared object: its values are swapped when the theme changes, so `colors.green` read while drawing is always current.
export const colors = { ...light };
let themeVersion = 0, darkMode = false;
export const isDarkTheme = () => darkMode;
export function applyPalette(scheme: 'light' | 'dark') {
  if ((scheme === 'dark') === darkMode) return;
  darkMode = scheme === 'dark';
  Object.assign(colors, darkMode ? dark : light);
  themeVersion++;
}
// Styles that follow the theme: `themed(() => StyleSheet.create({...}))` rebuilds the sheet the first time it is read after a theme change.
export function themed<T extends object>(make: () => T): T {
  let cache: T | null = null, builtFor = -1;
  const current = () => { if (!cache || builtFor !== themeVersion) { cache = make(); builtFor = themeVersion; } return cache; };
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get(current(), key),
    has: (_, key) => Reflect.has(current(), key),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_, key) => { const found = Reflect.getOwnPropertyDescriptor(current(), key); return found && { ...found, configurable: true }; },
  });
}
// Soft elevation used on cards and panels so they lift off the page without heavy borders.
const lift = { boxShadow: '0 2px 8px rgba(32,50,55,0.025)' } as const;
export const fonts = { regular: 'AgentMartBody', semibold: 'AgentMartBodySemiBold', bold: 'AgentMartBodyBold', heading: 'AgentMartHeading', headingBold: 'AgentMartHeadingExtraBold' };
export const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, paddingBottom: 36, gap: 24, width: '100%', maxWidth: 1280, alignSelf: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { color: colors.green, fontSize: 27, fontWeight: '800', letterSpacing: -1 },
  eyebrow: { fontSize: 12, letterSpacing: 1.5, fontWeight: '700', color: colors.green },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6, color: colors.ink },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  heading: { fontSize: 18, fontWeight: '700', color: colors.ink },
  preview: { backgroundColor: '#e6eaef', borderRadius: 10, padding: 13, flexDirection: 'row', gap: 9, alignItems: 'flex-start' },
  previewText: { flex: 1, fontSize: 13, color: '#475569', lineHeight: 19 },
  hero: { backgroundColor: colors.deep, padding: 24, borderRadius: 14, gap: 14, overflow: 'hidden' },
  heroTitle: { color: colors.deep, fontSize: 30, lineHeight: 37, fontWeight: '800', letterSpacing: -0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.surface, justifyContent: 'center' },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: 14, color: colors.green },
  chipTextActive: { color: 'white', fontWeight: '600' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line, ...lift },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.ink, minHeight: 48, paddingVertical: 12 },
  filterLabel: { fontSize: 14, fontWeight: '600', color: colors.muted, marginBottom: 8 },
  filterRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, ...lift },
  art: { width: '100%', aspectRatio: 16 / 10, backgroundColor: '#E7F3F1', overflow: 'hidden' },
  eyebrowSmall: { flex: 1, fontSize: 11, letterSpacing: 0.8, fontWeight: '700', color: colors.green },
  heartInline: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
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
  primary: { borderRadius: 8, backgroundColor: colors.green, minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(32,50,55,0.06)' },
  primaryText: { color: 'white', fontWeight: '600', fontSize: 15, letterSpacing: 0.2 },
  disabled: { opacity: 0.5 },
  empty: { backgroundColor: colors.surface, borderRadius: 14, padding: 24, borderWidth: 1, borderColor: colors.line, alignItems: 'center', gap: 14 },
  panel: { padding: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14, gap: 12, ...lift },
  message: { minHeight: 120, fontFamily: fonts.regular, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14, fontSize: 16, lineHeight: 23, color: colors.ink, backgroundColor: colors.surface, textAlignVertical: 'top' },
  compareColumn: { width: 255, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.surface, overflow: 'hidden' },
  comparisonValue: { borderTopWidth: 1, borderColor: colors.line, padding: 15, minHeight: 82, gap: 6 },
  toast: { position: 'absolute', left: 16, right: 16, bottom: 18, borderRadius: 12, backgroundColor: colors.deep, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  toastText: { flex: 1, color: 'white', lineHeight: 21, fontSize: 14 },
}));
