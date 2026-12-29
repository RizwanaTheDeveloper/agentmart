import type { Purchase } from 'expo-iap';

// Each purchase is marked with the wallet it is for, so a pack that is recovered later goes to the right one: the same phone may be used
// by several accounts, and one account has a buyer wallet and a seller wallet. The account id is random, not personal information.
export const purchaseOwner = (wallet: 'buyer' | 'seller', accountId: string) => `${wallet}:${accountId}`.slice(0, 64);

// Purchases made before this marking existed carry no owner and go to the wallet that is open.
export function ownedBy(purchase: Purchase, wallet: 'buyer' | 'seller', accountId: string) {
  const owner = 'obfuscatedAccountIdAndroid' in purchase ? purchase.obfuscatedAccountIdAndroid : null;
  return !owner || owner === purchaseOwner(wallet, accountId);
}
