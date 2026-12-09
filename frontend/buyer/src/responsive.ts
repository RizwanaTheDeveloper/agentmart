import { useWindowDimensions } from 'react-native';

/** Layout sizes derived from the current window, so phones, foldables, tablets and rotation all fit. */
export function useResponsive() {
  const { width, height, fontScale } = useWindowDimensions();
  const layoutWidth = width / Math.max(1, fontScale);
  const compact = layoutWidth < 360, tablet = layoutWidth >= 600;
  return {
    width, height, compact, tablet,
    pad: compact ? 10 : width < 600 ? 12 : width >= 1200 ? 36 : 28,
    gap: compact ? 12 : 14,
    columns: width >= 1000 ? 3 : width >= 600 ? 2 : 1,
    artHeight: Math.round(Math.min(240, Math.max(180, width * 0.5))),
    columnWidth: Math.min(255, Math.max(200, width - 56)),
  };
}
