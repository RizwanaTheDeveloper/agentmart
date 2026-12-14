import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';

// The buyer's profile picture. It is kept on this device, for this account: the chosen photo is cropped square and shrunk to a small avatar first,
// so it stays light to store and the Profile, Settings and any other screen show the same picture at once.
const storageKey = (userId: string) => `agentmart-profile-photo-v1:${userId}`;
const photos: Record<string, string> = {};
const loaded = new Set<string>();
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());
const AVATAR_SIZE = 384;

export function useProfilePhoto(userId?: string) {
  const [, bump] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { const listener = () => bump(n => n + 1); listeners.add(listener); return () => { listeners.delete(listener); }; }, []);
  useEffect(() => {
    if (!userId || loaded.has(userId)) return;
    void AsyncStorage.getItem(storageKey(userId)).catch(() => null).then(value => { loaded.add(userId); if (value) photos[userId] = value; publish(); });
  }, [userId]);

  const pick = useCallback(async () => {
    if (!userId || busy) return;
    setBusy(true); setError('');
    try {
      // Choosing from the gallery needs no permission on Android 13+ and the web; older phones and iOS ask the first time.
      const chosen = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
      if (chosen.canceled || !chosen.assets?.[0]) return;
      const asset = chosen.assets[0];
      const small = await ImageManipulator.manipulateAsync(asset.uri, [{ resize: asset.width >= asset.height ? { height: AVATAR_SIZE } : { width: AVATAR_SIZE } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      if (!small.base64) throw Error('Could not read that photo. Try another one.');
      const uri = `data:image/jpeg;base64,${small.base64}`;
      await AsyncStorage.setItem(storageKey(userId), uri);
      photos[userId] = uri; loaded.add(userId); publish();
    } catch (e) { setError((e as Error).message || 'Could not use that photo. Try another one.'); }
    finally { setBusy(false); }
  }, [userId, busy]);

  const remove = useCallback(async () => {
    if (!userId) return;
    delete photos[userId]; publish();
    await AsyncStorage.removeItem(storageKey(userId)).catch(() => undefined);
  }, [userId]);

  return { uri: userId ? photos[userId] || '' : '', pick, remove, busy, error };
}
