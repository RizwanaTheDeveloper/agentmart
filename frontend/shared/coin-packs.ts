// The coin pack look, shared by the buyer and seller wallets: the same tints, and the same number of coins stacked on each pack.
export const packTints = ['#FFE6F2', '#EBE3FF', '#E0F8EE'];

// How many coins are stacked on a pack's logo, and how many face-up coins sit beside it.
export function packStack(coins: number) {
  return { stacked: coins >= 1000 ? 6 : coins >= 500 ? 4 : 2, faces: coins >= 500 ? 2 : 1 };
}
