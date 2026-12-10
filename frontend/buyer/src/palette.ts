// Theme colours and light/dark state, kept free of react-native so Seller Studio (web, Vite) can import them too.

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
