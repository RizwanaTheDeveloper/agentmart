// Web and iPhone: no coin purchases yet. The Buy buttons still show, and tapping one explains that purchases are set up in the
// Android app for now. The Android build uses coin-purchase.native.tsx, which has the same shape.
import { useState } from 'react';

export type CoinPurchase = {
  status: 'unavailable' | 'connecting' | 'ready';
  buying: string;
  error: string;
  notice: string;
  priceOf: (productId: string) => string | undefined;
  buy: (productId: string) => void;
};

export function useCoinPurchase(_options: { token: string; productIds: string[]; onCredited: () => void; creditPath?: string }): CoinPurchase {
  const [error, setError] = useState('');
  return {
    status: 'unavailable',
    buying: '',
    error,
    notice: '',
    priceOf: () => undefined,
    buy: () => setError('Coin purchases are set up in the Android app for now. Please buy from the Android app.'),
  };
}
