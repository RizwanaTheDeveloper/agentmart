// Buying coins on Android with Google Play Billing (expo-iap). The server checks each purchase with Google and adds the coins
// once; the device only clears its copy of the purchase after the server has recorded it.
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { getAvailablePurchases, useIAP, type Purchase } from 'expo-iap';
import { useAuth } from './auth/AuthProvider';
import { ownedBy, purchaseOwner } from './purchase-owner';
import { buyerApi } from './api';
import type { CoinPurchase } from './coin-purchase';

function useStoreCoinPurchase({ token, productIds, onCredited }: { token: string; productIds: string[]; onCredited: () => void }): CoinPurchase {
  const android = Platform.OS === 'android';
  const [buying, setBuying] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const accountId = useAuth().session?.user.id || '';
  const crediting = useRef(new Set<string>());

  const { connected, products, fetchProducts, requestPurchase, finishTransaction } = useIAP({
    onPurchaseSuccess: purchase => void credit(purchase),
    onPurchaseError: e => {
      setBuying('');
      if (!/cancel/i.test(e.message || '')) setError(e.message || 'The purchase did not go through. No coins were charged.');
    },
  });

  const ids = productIds.join(','), productIdsRef = useRef(productIds);
  useEffect(() => { productIdsRef.current = productIds; });

  // Google confirms the purchase, the server adds the coins once, and then the device clears its copy of the purchase.
  async function credit(purchase: Purchase) {
    const purchaseToken = purchase.purchaseToken || '';
    if (!token || !purchaseToken) {
      setBuying('');
      setError('Google Play did not return a purchase token. No coins were added.');
      return;
    }
    if (purchase.purchaseState === 'pending') {
      setBuying('');
      setNotice('Your payment is still being processed. The coins are added once Google Play confirms it.');
      return;
    }
    if (crediting.current.has(purchaseToken)) return;
    crediting.current.add(purchaseToken);
    try {
      const result = await buyerApi<{ credited: boolean; balance: number }>('coins/purchase', { method: 'POST', token, body: { productId: purchase.productId, purchaseToken } });
      // If the server has already used the purchase, this fails quietly; it also clears a purchase the server could not use.
      await finishTransaction({ purchase, isConsumable: true }).catch(() => undefined);
      setError('');
      setNotice(result.credited ? 'Coins added to your wallet.' : 'These coins were already added to your wallet.');
      onCredited();
    } catch (e) {
      setError((e as Error).message || 'Your coins could not be added. Please try again.');
    } finally {
      crediting.current.delete(purchaseToken);
      setBuying('');
    }
  }

  // A paid pack whose coins never arrived (the connection dropped, or the app closed) is still held by Google Play: add it now.
  const creditNow = useRef(credit);
  useEffect(() => { creditNow.current = credit; });
  useEffect(() => {
    if (!android || !connected || !token || !accountId) return;
    let active = true;
    void getAvailablePurchases().then(async purchases => {
      for (const purchase of purchases || []) if (active && productIdsRef.current.includes(purchase.productId) && purchase.purchaseState !== 'pending' && ownedBy(purchase, 'buyer', accountId)) await creditNow.current(purchase);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [android, connected, token, accountId, ids]);

  // Prices come from Google Play for the coin pack product IDs.
  useEffect(() => {
    if (!android || !connected || !ids) return;
    void Promise.resolve()
      .then(() => fetchProducts({ skus: ids.split(','), type: 'in-app' }))
      .catch(() => setError('Prices could not be loaded from Google Play. Please try again.'));
  }, [android, connected, ids, fetchProducts]);

  function buy(productId: string) {
    if (!token) { setError('Sign in to buy coins.'); return; }
    setError(''); setNotice(''); setBuying(productId);
    requestPurchase({ type: 'in-app', request: { google: { skus: [productId], obfuscatedAccountId: purchaseOwner('buyer', accountId) } } }).catch(e => {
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
function useMissingStore(_options: { token: string; productIds: string[]; onCredited: () => void }): CoinPurchase {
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
