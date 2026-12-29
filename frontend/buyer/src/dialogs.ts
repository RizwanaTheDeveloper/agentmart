import { Alert, Platform } from 'react-native';
import { t } from './i18n';

// Alert does nothing in a browser, so the browser's own dialogs are used there. Pass text that is already translated.
export function showMessage(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}
export function askFirst(title: string, message: string, action: string, onConfirm: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${message}`)) onConfirm(); }
  else Alert.alert(title, message, [{ text: t('Cancel'), style: 'cancel' }, { text: action, style: 'destructive', onPress: onConfirm }]);
}
