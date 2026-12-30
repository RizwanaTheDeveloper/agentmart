// The seller's profile picture, kept on this device for this account, as the web page keeps it in its browser.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const storageKey = (userId: string) => `agentmart-seller-photo-v1:${userId}`;

export function useSellerPhoto(userId: string) {
  // Kept with its account, so one seller's photo is never shown to the next.
  const [kept, setKept] = useState({ userId: '', photo: '', error: '' });
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey(userId)).catch(() => null).then(photo => { if (active) setKept({ userId, photo: photo || '', error: '' }); });
    return () => { active = false; };
  }, [userId]);
  const mine = kept.userId === userId;
  async function save(photo: string) {
    try { await AsyncStorage.setItem(storageKey(userId), photo); setKept({ userId, photo, error: '' }); }
    catch { setKept(now => ({ ...now, error: 'Could not use that photo. Try another one.' })); }
  }
  function remove() {
    setKept({ userId, photo: '', error: '' });
    void AsyncStorage.removeItem(storageKey(userId)).catch(() => undefined);
  }
  return { photo: mine ? kept.photo : '', error: mine ? kept.error : '', save, remove };
}
