import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { styles as s } from '../theme';

export default function SellerUnavailable() {
  return <View style={s.screen}><View style={s.error}>
    <Text accessibilityRole="header" style={s.title}>Seller Studio is not connected</Text>
    <Text style={s.text}>The seller workspace is not available in this app yet. Please contact the app administrator.</Text>
    <Pressable accessibilityRole="button" onPress={() => router.replace({ pathname: '/login', params: { workspace: 'seller' } })} style={s.button}>
      <Text style={s.buttonText}>Back to account</Text>
    </Pressable>
  </View></View>;
}
