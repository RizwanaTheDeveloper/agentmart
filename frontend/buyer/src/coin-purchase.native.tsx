// Buying coins on Android with Google Play Billing (expo-iap). The server checks each purchase with Google and adds the coins
// once; the device only clears its copy of the purchase after the server has recorded it.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useIAP, type Purchase } from 'expo-iap';
import { buyerApi } from './api';
import type { CoinPurchase } from './coin-purchase';

function useStoreCoinPurchase({ token, productIds, onCredited, creditPath = 'coins/purchase' }: { token: string; productIds: string[]; onCredited: () => void; creditPath?: string }): CoinPurchase {
  const android = Platform.OS === 'android';
  const [buying, setBuying] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const { connected, products, fetchProducts, requestPurchase, finishTransaction } = useIAP({
    onPurchaseSuccess: purchase => void credit(purchase),
    onPurchaseError: e => {
      setBuying('');
      if (!/cancel/i.test(e.message || '')) setError(e.message || 'The purchase did not go through. No coins were charged.');
    },
  });

  // Google confirms the purchase, the server adds the coins once, and then the device clears its copy of the purchase.
  async function credit(purchase: Purchase) {
    const purchaseToken = purchase.purchaseToken || '';
    if (!token || !purchaseToken) {
      setBuying('');
      setError('Google Play did not return a purchase token. No coins were added.');
      return;
    }
    try {
      await buyerApi<{ credited: boolean; balance: number }>(creditPath, { method: 'POST', token, body: { productId: purchase.productId, purchaseToken } });
      // If the server has already used the purchase, this fails quietly; it also clears a purchase the server could not use.
      await finishTransaction({ purchase, isConsumable: true }).catch(() => undefined);
      setNotice('Coins added to your wallet.');
      onCredited();
    } catch (e) {
      setError((e as Error).message || 'Your coins could not be added. Please try again.');
    } finally {
      setBuying('');
    }
  }

  // Prices come from Google Play for the coin pack product IDs.
  const ids = productIds.join(',');
  useEffect(() => {
    if (!android || !connected || !ids) return;
    void Promise.resolve()
      .then(() => fetchProducts({ skus: ids.split(','), type: 'in-app' }))
      .catch(() => setError('Prices could not be loaded from Google Play. Please try again.'));
  }, [android, connected, ids, fetchProducts]);

  function buy(productId: string) {
    if (!token) { setError('Sign in to buy coins.'); return; }
    setError(''); setNotice(''); setBuying(productId);
    requestPurchase({ type: 'in-app', request: { google: { skus: [productId] } } }).catch(e => {
      setBuying('');
      if (!/cancel/i.test((e as Error).message || '')) setError((e as Error).message || 'The purchase could not start. Please try again.');
    });
  }

  return {
    status: !android ? 'unavailable' : connected ? 'ready' : 'connecting',
    buying,
    error,
    notice,
    priceOf: productId => products.find(p => p.id === productId)?.displayPrice,
    buy,
  };
}

// An app installed before expo-iap was added (or Expo Go) has no purchase module: calling the store there crashes, so say so instead.
function useMissingStore(_options: { token: string; productIds: string[]; onCredited: () => void; creditPath?: string }): CoinPurchase {
  const [error, setError] = useState('');
  return {
    status: 'unavailable',
    buying: '',
    error,
    notice: '',
    priceOf: () => undefined,
    buy: () => setError('Coin purchases need the latest version of the app. Please update the app and try again.'),
  };
}

export const useCoinPurchase = requireOptionalNativeModule('ExpoIap') ? useStoreCoinPurchase : useMissingStore;
