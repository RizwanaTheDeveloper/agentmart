// Web preview: there is no store here, so buying says where coins are bought.
export function useCoinStore(onResult: (detail: object) => void, _accountId: string) {
  return {
    handle(message: string) {
      if (message.startsWith('agentmart:buy-coins:')) onResult({ error: 'Coin packs are bought in the Android app for now.' });
      return true;
    },
  };
}
