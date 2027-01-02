// Looks villages up while the seller types one (after a short pause), inside the chosen state and district.
import { useCallback, useEffect, useRef, useState } from 'react';
import { findPlaces, type Place } from './location';

const PAUSE_MS = 600;

export function useVillageSearch(state: string, district: string) {
  const [places, setPlaces] = useState<Place[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wanted = useRef('');

  useEffect(() => () => clearTimeout(timer.current), []);

  const search = useCallback((typed: string) => {
    clearTimeout(timer.current);
    const name = typed.trim();
    wanted.current = name;
    if (name.length < 3) { setPlaces([]); return; }
    timer.current = setTimeout(() => {
      findPlaces(name, state, district)
        .then(list => { if (wanted.current === name) setPlaces(list); })
        .catch(() => undefined); // Offline or busy: the boxes can still be typed by hand.
    }, PAUSE_MS);
  }, [state, district]);

  const clear = useCallback(() => { wanted.current = ''; setPlaces([]); }, []);

  return { places, search, clear };
}
