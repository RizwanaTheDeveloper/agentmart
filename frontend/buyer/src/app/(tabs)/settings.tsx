import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BuyerSettings from '../../BuyerSettings';
import { colors, themed } from '../../theme';

export default function Settings() {
  return <SafeAreaView edges={['left', 'right']} style={s.screen}><BuyerSettings /></SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, minHeight: 0, backgroundColor: colors.background },
}));
