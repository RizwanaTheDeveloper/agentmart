// The web pages name their icons after the Lucide set; these are the closest ones in the app's icon font.
import type { MaterialCommunityIcons } from '@expo/vector-icons';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
const icons: Record<string, Icon> = {
  briefcase: 'briefcase-outline', 'user-cog': 'account-cog-outline', bell: 'bell-outline', 'bell-ring': 'bell-ring-outline', 'messages-square': 'forum-outline', clock: 'clock-outline', eye: 'eye-outline', 'eye-off': 'eye-off-outline',
  bookmark: 'bookmark-outline', 'building-2': 'office-building-outline', building2: 'office-building-outline', 'package-check': 'package-variant-closed-check', globe: 'web', contrast: 'circle-half-full', 'indian-rupee': 'currency-inr', gauge: 'speedometer',
  'key-round': 'key-outline', 'trash-2': 'trash-can-outline', trash2: 'trash-can-outline', 'circle-help': 'help-circle-outline', 'circle-question-mark': 'help-circle-outline', 'file-lock-2': 'file-lock-outline', 'file-lock': 'file-lock-outline', info: 'information-outline', smartphone: 'cellphone',
  'layout-dashboard': 'view-dashboard-outline', 'map-pin': 'map-marker-outline', map: 'map-outline', files: 'file-multiple-outline', calculator: 'calculator-variant-outline', 'chart-no-axes-combined': 'chart-line', wallet: 'wallet-outline',
  settings: 'cog-outline', 'circle-user-round': 'account-circle-outline', 'log-out': 'logout', plus: 'plus', check: 'check', x: 'close',
};
export const lucide = (name?: string): Icon => icons[name || ''] || 'circle-outline';
