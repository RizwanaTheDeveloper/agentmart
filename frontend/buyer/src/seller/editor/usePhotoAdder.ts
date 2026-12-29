// The "add photos" action for the Media tab: choose, shrink, check with the server, then hand the good ones back to the form.
import { useState } from 'react';
import type { Perform } from '../workspace';
import { MAX_PHOTOS } from './values';
import { checkPhotos, chooseImages, readAssets } from './photos';

export function usePhotoAdder({ photos, onAdd, perform }: { photos: string[]; onAdd: (urls: string[]) => void; perform: Perform }) {
  const [checking, setChecking] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [notice, setNotice] = useState('');

  async function add() {
    setIssues([]);
    setNotice('');
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { setNotice(`You can add up to ${MAX_PHOTOS} photos.`); return; }
    let assets;
    try {
      assets = await chooseImages(room);
    } catch {
      setNotice('The photo library could not be opened.');
      return;
    }
    if (!assets.length) return;

    const { photos: next, problem } = await readAssets(assets.slice(0, room), photos);
    const extra = assets.length > room ? `Only the first ${room} photos were added (limit ${MAX_PHOTOS}).` : '';
    if (next.length) {
      setChecking(true);
      const result = await checkPhotos(next, perform);
      setChecking(false);
      setIssues(result.issues);
      if (result.good.length) onAdd(result.good.map(photo => photo.url));
    }
    setNotice(problem || extra);
  }

  return { checking, issues, notice, add };
}
