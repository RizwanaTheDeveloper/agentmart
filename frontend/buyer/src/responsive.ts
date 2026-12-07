import { useWindowDimensions } from 'react-native';

/** Layout sizes derived from the current window, so phones, foldables, tablets and rotation all fit. */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const compact = width < 360, tablet = width >= 600;
  return {
    width, height, compact, tablet,
    pad: compact ? 12 : width < 600 ? 16 : 24,
    gap: compact ? 14 : 20,
    columns: width >= 1000 ? 3 : width >= 600 ? 2 : 1,
    artHeight: Math.round(Math.min(180, Math.max(120, width * 0.36))),
    columnWidth: Math.min(255, Math.max(200, width - 56)),
  };
}
