import { useSyncExternalStore } from 'react';

// Switching between the Buyer and Seller workspace changes the account's role on the server, which can take a moment
// (a sleeping server may need a few seconds to wake). The screen changes at once; this remembers that the switch is still
// finishing so the destination shows its loading state instead of the wrong screen, and the failure can be reported.
let target: 'BUYER' | 'SELLER' | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

// Runs the switch in the background. Resolves with an error message, or '' on success.
export async function beginRoleSwitch(role: 'BUYER' | 'SELLER', run: () => Promise<void>): Promise<string> {
  target = role; emit();
  try { await run(); return ''; }
  catch (error) { return (error as Error).message || 'Could not switch accounts. Try again.'; }
  finally { target = null; emit(); }
}
export function useRoleSwitch() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => target, () => null);
}
