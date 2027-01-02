// The Seller wallet read from the Seller server, giving WalletScreen the same words as seller/app/seller-wallet.tsx.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { dateLocale } from '../../i18n';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import { keepWallet, keptWallet, restoreWallet } from '../../wallet-cache';
import type { Wallet } from '../lib/slot';
import { useCoinStore } from './coin-store';
import { sellerFetch } from './useSellerWorkspace';

type Summary = { balance: number; cost: number; freeReplies: number; packs: Record<string, number> };
type Entry = { id: string; delta: number; reason: string; created: string };
type Purchase = { productId?: string; purchaseToken?: string; cancelled?: boolean; error?: string };
const reasons: Record<string, string> = { starter: 'Starting coins', airaa: 'Airaa reply', refund: 'Refund', manual: 'Manual grant' };
const inApp = Platform.OS !== 'web';
const LOAD_FAILED = 'Your wallet could not be loaded.';
const ADD_FAILED = 'Your coins could not be added. Please try again.';

type Kept = { summary: Summary; entries: Entry[] };

export function useWallet(origin: string, account: string, language: string) {
  const [summary, setSummary] = useState<Summary | null>(() => keptWallet<Kept>('seller:' + account)?.summary ?? null);
  const [entries, setEntries] = useState<Entry[]>(() => keptWallet<Kept>('seller:' + account)?.entries ?? []);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState('');
  const [notice, setNotice] = useState('');
  const [purchaseError, setPurchaseError] = useState('');
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const kept = await restoreWallet<Kept>('seller:' + account);
    if (kept?.summary) setSummary(kept.summary);
    if (kept?.entries) setEntries(kept.entries);
    try {
      // Each part shows as soon as it arrives: the balance does not wait for the history.
      await Promise.all([
        (async () => {
          const reply = await sellerFetch(origin, account, '/api/buyer/seller/coins');
          const body = await reply.json() as Summary & { error?: string };
          if (!reply.ok) throw Error(body.error || LOAD_FAILED);
          setSummary(body); keepWallet('seller:' + account, { summary: body });
        })(),
        (async () => {
          const reply = await sellerFetch(origin, account, '/api/buyer/seller/coins/history');
          const body = await reply.json() as { entries?: Entry[] };
          const list = Array.isArray(body.entries) ? body.entries : [];
          setEntries(list); keepWallet('seller:' + account, { entries: list });
        })(),
      ]);
    } catch (e) { setError(e instanceof Error ? e.message : LOAD_FAILED); }
    finally { setLoading(false); }
  }, [origin, account]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  // A purchase is cleared with Google Play only after the server has added its coins.
  const storeRef = useRef<(message: string) => boolean>(() => false);
  async function credit(purchase: Purchase) {
    if (purchase.cancelled) { setBuying(''); return; }
    if (purchase.error) { setBuying(''); setPurchaseError(purchase.error); return; }
    try {
      const reply = await sellerFetch(origin, account, '/api/buyer/seller/coins/purchase', { method: 'POST', body: JSON.stringify({ productId: purchase.productId, purchaseToken: purchase.purchaseToken }) });
      const body = await reply.json() as { error?: string; credited?: boolean };
      if (!reply.ok) throw Error(body.error || ADD_FAILED);
      storeRef.current('agentmart:coin-credited:' + purchase.purchaseToken);
      setNotice(body.credited === false ? 'These coins were already added to your wallet.' : 'Coins added to your wallet.');
      await load();
    } catch (e) { setPurchaseError(e instanceof Error ? e.message : ADD_FAILED); }
    finally { setBuying(''); }
  }
  const store = useCoinStore(detail => void credit(detail as Purchase), account);
  useEffect(() => { storeRef.current = store.handle; });
  // Paid packs that never reached the server (the connection dropped, or the app closed) are added now.
  useEffect(() => { storeRef.current('agentmart:restore-coins'); }, []);

  const packs = Object.entries(summary?.packs ?? {}).sort((a, b) => a[1] - b[1]);
  const wallet: Wallet = {
    balance: loading && !summary ? '' : (summary?.balance ?? 0).toLocaleString(),
    loading,
    error: error && t(error),
    tip: summary ? t(`The first ${summary.freeReplies} Airaa replies are free. After that each reply costs ${summary.cost} coins, and Airaa asks before spending them.`) : '',
    note: inApp ? '' : t('Coin packs are bought in the Android app.'),
    notice: notice && t(notice),
    purchaseError: purchaseError && t(purchaseError),
    empty: entries.length === 0 && !loading ? t('Nothing yet. Your starting coins and Airaa replies will show here.') : '',
    packs: packs.map(([productId, coins]) => ({ coins: coins.toLocaleString(), label: t(buying === productId ? 'Buying…' : 'Buy'), disabled: !inApp || !!buying })),
    history: entries.map(e => ({
      title: t(reasons[e.reason] || e.reason),
      when: new Date(e.created).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
      amount: `${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta).toLocaleString()}`, added: e.delta > 0,
    })),
  };
  function buy(index: number) {
    const productId = packs[index]?.[0];
    if (!productId) return;
    setNotice(''); setPurchaseError(''); setBuying(productId);
    store.handle('agentmart:buy-coins:' + productId);
  }
  return { wallet, refresh: () => void load(), buy };
}
