// Colours and font Seller Studio's pages use in the browser, shared by its React Native screens.
import { Platform } from 'react-native';

export const palettes = {
  light: { violet: '#6534DC', pink: '#D63ABD', ink: '#2E2A3D', muted: '#716B82', card: '#FFFFFF', line: 'rgba(101,52,220,0.12)', track: '#E5DEF5', link: '#187D68',
    page: 'radial-gradient(ellipse at 1% 0%, #C9E1FB 0%, transparent 60%), radial-gradient(ellipse at 100% 20%, #FFE4CC 0%, transparent 55%), linear-gradient(180deg, #E8E8FA 0%, #FDEBF2 55%, #FFF2F7 100%)', pageColor: '#FDEBF2',
    fill: 'linear-gradient(105deg, #6534DC, #C923C3)', shadow: '0 14px 34px -18px rgba(101,52,220,0.45)',
    tints: ['#F1EBFE, #FBF8FF', '#FDEAF6, #FFF8FC', '#E6F1FD, #F7FBFF'], tones: ['#6534DC', '#D63ABD', '#3B8FE8'] },
  dark: { violet: '#A88BFF', pink: '#F07BD6', ink: '#F1ECFA', muted: '#828C97', card: '#2A202F', line: '#46364E', track: '#3B2E42', link: '#AEBAC8',
    page: 'linear-gradient(180deg, #251D35 0%, #19131F 100%)', pageColor: '#19131F',
    fill: 'linear-gradient(105deg, #7445BA, #A83CA4)', shadow: '0 14px 34px -20px rgba(0,0,0,0.7)',
    tints: ['#302145, #2A202F', '#411F37, #2A202F', '#1D2F44, #2A202F'], tones: ['#A88BFF', '#F07BD6', '#7DB8F5'] },
};
export const font = Platform.OS === 'web' ? 'system-ui, -apple-system, "Segoe UI", sans-serif' : undefined;
