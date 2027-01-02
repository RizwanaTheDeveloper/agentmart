import AsyncStorage from '@react-native-async-storage/async-storage';
import { buyerApi } from './api';

// The last figures of each wallet, kept on the device per account, so the Wallet shows at once and fresh figures
// then replace them. Buyer wallets are also loaded right after sign-in, before the Wallet is opened.
const memory = new Map<string, object>();
const stored = (key: string) => 'wallet:' + key;

export const keptWallet = <T extends object>(key: string) => memory.get(key) as Partial<T> | undefined;
export async function restoreWallet<T extends object>(key: string) {
  if (!memory.has(key)) {
    try {
      const raw = await AsyncStorage.getItem(stored(key));
      if (raw && !memory.has(key)) memory.set(key, JSON.parse(raw) as object);
    } catch { /* The copy on the device is optional. */ }
  }
  return keptWallet<T>(key);
}
export function keepWallet(key: string, part: object) {
  const next = { ...memory.get(key), ...part };
  memory.set(key, next);
  void AsyncStorage.setItem(stored(key), JSON.stringify(next)).catch(() => undefined);
}

export type CoinPack = { productId: string; coins: number };
export type CoinEntry = { id: string; delta: number; reason: string; ref: string; created: string };
export type BuyerWallet = { balance: number; packs: CoinPack[]; entries: CoinEntry[] };
export const buyerWalletKey = (userId: string) => 'buyer:' + userId;

// The balance and packs are handed over as soon as they arrive, without waiting for the history.
export async function loadBuyerWallet(userId: string, token: string, show?: (part: Partial<BuyerWallet>) => void) {
  const keep = (part: Partial<BuyerWallet>) => { keepWallet(buyerWalletKey(userId), part); show?.(part); };
  await Promise.all([
    buyerApi<{ balance: number; packs: Record<string, number> }>('coins', { token }).then(data => keep({
      balance: data.balance, packs: Object.entries(data.packs).map(([productId, coins]) => ({ productId, coins })).sort((a, b) => a.coins - b.coins),
    })),
    buyerApi<{ entries: CoinEntry[] }>('coins/history', { token }).then(history => keep({ entries: history.entries })),
  ]);
}
