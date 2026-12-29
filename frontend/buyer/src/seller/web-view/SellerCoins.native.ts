// Seller top-ups on Android: the Seller Studio page asks for a coin pack, this buys it with Google Play, and hands the purchase back
// to the page, which sends it to the server. The server adds the coins once; then the purchase is cleared here.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { getAvailablePurchases, useIAP, type Purchase } from 'expo-iap';
import { useEffect, useRef, type RefObject } from 'react';
import type WebView from 'react-native-webview';
import { ownedBy, purchaseOwner } from '../../purchase-owner';

const BUY = 'agentmart:buy-coins:';
const CREDITED = 'agentmart:coin-credited:';
const RESTORE = 'agentmart:restore-coins';
const storeAvailable = Platform.OS === 'android' && !!requireOptionalNativeModule('ExpoIap');

type Bridge = { handle: (message: string) => boolean };

function useStoreSellerCoins(send: (detail: object) => void, accountId: string): Bridge {
  const pending = useRef(new Map<string, Purchase>());
  const { connected, requestPurchase, finishTransaction } = useIAP({
    onPurchaseSuccess: purchase => {
      const purchaseToken = purchase.purchaseToken || '';
      if (!purchaseToken) { send({ error: 'Google Play did not return a purchase token. No coins were added.' }); return; }
      if (purchase.purchaseState === 'pending') { send({ error: 'Your payment is still being processed. The coins are added once Google Play confirms it.' }); return; }
      pending.current.set(purchaseToken, purchase);
      send({ productId: purchase.productId, purchaseToken });
    },
    onPurchaseError: e => {
      if (/cancel/i.test(e.message || '')) send({ cancelled: true });
      else send({ error: e.message || 'The purchase did not go through. No coins were charged.' });
    },
  });
  // The Wallet page asks for paid packs whose coins never arrived (the connection dropped, or the app closed). Google Play still holds them.
  const restoreWanted = useRef(false);
  function restore() {
    restoreWanted.current = false;
    void getAvailablePurchases().then(purchases => {
      for (const purchase of purchases || []) {
        if (!purchase.purchaseToken || purchase.purchaseState === 'pending' || !purchase.productId.startsWith('coins_') || !ownedBy(purchase, 'seller', accountId)) continue;
        pending.current.set(purchase.purchaseToken, purchase);
        send({ productId: purchase.productId, purchaseToken: purchase.purchaseToken });
      }
    }).catch(() => undefined);
  }
  useEffect(() => { if (connected && restoreWanted.current) restore(); }, [connected]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    handle(message) {
      if (message === RESTORE) {
        if (connected) restore(); else restoreWanted.current = true;
        return true;
      }
      if (message.startsWith(BUY)) {
        const productId = message.slice(BUY.length);
        requestPurchase({ type: 'in-app', request: { google: { skus: [productId], obfuscatedAccountId: purchaseOwner('seller', accountId) } } }).catch(e => {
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
function useMissingSellerCoins(send: (detail: object) => void, _accountId: string): Bridge {
  return {
    handle(message) {
      if (!message.startsWith(BUY)) return message === RESTORE || message.startsWith(CREDITED);
      send({ error: 'Coin packs are bought in the Android app for now.' });
      return true;
    },
  };
}

// Results go to whoever asked: the web-free Wallet, or (below) the Seller Studio page.
export const useSellerCoinResults = storeAvailable ? useStoreSellerCoins : useMissingSellerCoins;

export function useSellerCoins(page: RefObject<WebView<object> | null>, accountId: string): Bridge {
  // The page listens for the agentmart:coin-purchase event.
  return useSellerCoinResults(detail => page.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('agentmart:coin-purchase',{detail:${JSON.stringify(detail)}}));true;`), accountId);
}
