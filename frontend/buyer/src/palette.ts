// Theme colours and light/dark state, kept free of react-native so Seller Studio (web, Vite) can import them too.

// Shared with Seller Studio: purple brand with soft pastel accents.
const light = { green: '#7854B7', deep: '#292637', hover: '#63439A', emerald: '#A279C1', gold: '#E4E2FC', paleGold: '#E4E2FC', peach: '#FBD5EB', saved: '#B84560', ink: '#292637', muted: '#797384', line: '#E9DFF0', background: '#F5EEF9', surface: '#FCF7FC', sage: '#E4E2FC', soft: '#DFECFF', danger: '#B3261E', dangerSoft: '#FBEAEA' };
// The same purple brand on dark surfaces: the green is lifted slightly so it stays readable on dark backgrounds.
const dark: typeof light = { green: '#A279C1', deep: '#141220', hover: '#8D63AE', emerald: '#B895D3', gold: '#CFC6F0', paleGold: '#2A2540', peach: '#E3A8CC', saved: '#E07A92', ink: '#ECE9F4', muted: '#A39DB3', line: '#352F4A', background: '#16131F', surface: '#1F1B2D', sage: '#2A2540', soft: '#252238', danger: '#F2867D', dangerSoft: '#3A2326' };
// One shared object: its values are swapped when the theme changes, so `colors.green` read while drawing is always current.
// Deep violet shading (near-black, indigo, magenta-violet) used for the top bar, login backdrop, sidebar and primary buttons.
export const brandGradient = 'linear-gradient(160deg, #12062B 0%, #4C1DB5 38%, #1E0B45 58%, #8E2DC4 100%)';
export const buttonGradient = 'linear-gradient(135deg, #4C1DB5 0%, #7B2FC9 60%, #9B35CF 100%)';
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
