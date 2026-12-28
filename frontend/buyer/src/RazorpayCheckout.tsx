import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { AppText as Text } from './AppText';
import { colors } from './theme';
import { t } from './i18n';
import { checkoutOptions, checkoutScript, type CheckoutProps } from './checkout-types';

// Android and iOS: Razorpay's web checkout inside a WebView, so no extra native module is needed (works in Expo Go too).
function page(order: CheckoutProps['order']) {
  // "<" is escaped so that a name containing "</script>" cannot break out of the script.
  const options = JSON.stringify(checkoutOptions(order)).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>
<script src="${checkoutScript}" onerror="send({type:'failed',reason:'Could not load the payment page. Check your connection.'})"></script>
<script>
function send(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
var lastError='';var o=${options};
o.handler=function(r){send({type:'paid',paymentId:r.razorpay_payment_id,signature:r.razorpay_signature})};
o.modal={ondismiss:function(){send(lastError?{type:'failed',reason:lastError}:{type:'close'})}};
if(window.Razorpay){var c=new Razorpay(o);c.on('payment.failed',function(r){lastError=(r.error&&r.error.description)||'Payment failed.'});c.open()}
</script></body></html>`;
}

export default function RazorpayCheckout({ order, onPaid, onFailed, onClose }: CheckoutProps) {
  const [loading, setLoading] = useState(true);
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14 }}>
        <Text accessibilityRole="header" style={{ fontSize: 18, fontWeight: '700', color: colors.ink }}>{t('Secure payment')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} onPress={onClose}><Ionicons name="close" size={26} color={colors.ink} /></Pressable>
      </View>
      <WebView
        originWhitelist={['*']}
        source={{ html: page(order), baseUrl: 'https://api.razorpay.com' }}
        javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false}
        onLoadEnd={() => setLoading(false)}
        // UPI and banking apps are opened outside the WebView.
        onShouldStartLoadWithRequest={request => {
          if (/^(https?:|about:|data:)/i.test(request.url)) return true;
          void Linking.openURL(request.url).catch(() => undefined);
          return false;
        }}
        onMessage={event => {
          let message: { type?: string; paymentId?: string; signature?: string; reason?: string };
          try { message = JSON.parse(event.nativeEvent.data); } catch { return; }
          if (message.type === 'paid' && message.paymentId && message.signature) onPaid({ paymentId: message.paymentId, signature: message.signature });
          else if (message.type === 'failed') onFailed(message.reason || 'Payment failed.');
          else if (message.type === 'close') onClose();
        }}
      />
      {loading && <ActivityIndicator color={colors.green} style={{ position: 'absolute', top: '50%', alignSelf: 'center' }} />}
    </SafeAreaView>
  </Modal>;
}
