// Seller top-ups on Android: the Seller Studio page asks for a coin pack, this buys it with Google Play, and hands the purchase back
// to the page, which sends it to the server. The server adds the coins once; then the purchase is cleared here.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useIAP, type Purchase } from 'expo-iap';
import { useRef, type RefObject } from 'react';
import type WebView from 'react-native-webview';

const BUY = 'agentmart:buy-coins:';
const CREDITED = 'agentmart:coin-credited:';
const storeAvailable = Platform.OS === 'android' && !!requireOptionalNativeModule('ExpoIap');

type Bridge = { handle: (message: string) => boolean };

function useStoreSellerCoins(page: RefObject<WebView<object> | null>): Bridge {
  const pending = useRef(new Map<string, Purchase>());
  // Sends a result to the Seller Studio page, which listens for the agentmart:coin-purchase event.
  const send = (detail: object) => page.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('agentmart:coin-purchase',{detail:${JSON.stringify(detail)}}));true;`);
  const { requestPurchase, finishTransaction } = useIAP({
    onPurchaseSuccess: purchase => {
      const purchaseToken = purchase.purchaseToken || '';
      if (!purchaseToken) { send({ error: 'Google Play did not return a purchase token. No coins were added.' }); return; }
      pending.current.set(purchaseToken, purchase);
      send({ productId: purchase.productId, purchaseToken });
    },
    onPurchaseError: e => {
      if (/cancel/i.test(e.message || '')) send({ cancelled: true });
      else send({ error: e.message || 'The purchase did not go through. No coins were charged.' });
    },
  });
  return {
    handle(message) {
      if (message.startsWith(BUY)) {
        const productId = message.slice(BUY.length);
        requestPurchase({ type: 'in-app', request: { google: { skus: [productId] } } }).catch(e => {
          if (!/cancel/i.test((e as Error).message || '')) send({ error: (e as Error).message || 'The purchase could not start. Please try again.' });
          else send({ cancelled: true });
        });
        return true;
      }
      if (message.startsWith(CREDITED)) {
        const purchaseToken = message.slice(CREDITED.length);
        const purchase = pending.current.get(purchaseToken);
        pending.current.delete(purchaseToken);
        if (purchase) void finishTransaction({ purchase, isConsumable: true }).catch(() => undefined);
        return true;
      }
      return false;
    },
  };
}

// Web, iOS, or an app without the store module: say so instead of starting a purchase.
function useMissingSellerCoins(page: RefObject<WebView<object> | null>): Bridge {
  return {
    handle(message) {
      if (!message.startsWith(BUY)) return message.startsWith(CREDITED);
      page.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('agentmart:coin-purchase',{detail:${JSON.stringify({ error: 'Coin packs are bought in the Android app for now.' })}}));true;`);
      return true;
    },
  };
}

export const useSellerCoins = storeAvailable ? useStoreSellerCoins : useMissingSellerCoins;
