// Photos from the phone: choose, shrink to the web's size rule, and ask the server's AI to check them before they are added.
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { photoMessage, type PhotoProblem } from '../../../../shared/photo-problems';
import type { Perform } from '../workspace';
import { MAX_PHOTOS, PHOTO_CHARS } from './values';

const LONGEST_SIDE = 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type NewPhoto = { name: string; url: string };

export async function chooseImages(limit: number): Promise<ImagePicker.ImagePickerAsset[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: limit, quality: 1,
  });
  return result.canceled ? [] : result.assets;
}

export const isAllowedPhoto = (asset: ImagePicker.ImagePickerAsset) => !asset.mimeType || ALLOWED_TYPES.includes(asset.mimeType);

function resizeFor(asset: ImagePicker.ImagePickerAsset) {
  return asset.width >= asset.height
    ? { width: Math.min(LONGEST_SIDE, asset.width) }
    : { height: Math.min(LONGEST_SIDE, asset.height) };
}

async function encode(asset: ImagePicker.ImagePickerAsset, quality: number): Promise<string> {
  const out = await ImageManipulator.manipulateAsync(
    asset.uri,
    [{ resize: resizeFor(asset) }],
    { compress: quality, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );
  if (!out.base64) throw new Error('One image could not be read.');
  return `data:image/jpeg;base64,${out.base64}`;
}

// Same rule as the web: longest side 1024 px, JPEG, quality lowered in steps until the data URL fits the save limit.
export async function shrinkPhoto(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  let quality = 0.72;
  let url = await encode(asset, quality);
  while (url.length > PHOTO_CHARS && quality > 0.35) {
    quality -= 0.08;
    url = await encode(asset, quality);
  }
  return url;
}

// Shrinks each chosen image. Photos that do not fit the total limit stop the batch with a message.
export async function readAssets(assets: ImagePicker.ImagePickerAsset[], existing: string[]) {
  const photos: NewPhoto[] = [];
  let used = existing.reduce((sum, url) => sum + url.length, 0);
  let problem = '';
  for (const asset of assets) {
    if (!isAllowedPhoto(asset)) { problem = 'Choose JPEG, PNG or WebP images.'; continue; }
    try {
      const url = await shrinkPhoto(asset);
      if (used + url.length > MAX_PHOTOS * PHOTO_CHARS) {
        problem = 'The photos are too large together. Remove one or choose smaller images.';
        break;
      }
      used += url.length;
      photos.push({ name: asset.fileName || 'Photo', url });
    } catch {
      problem = 'One image could not be read.';
    }
  }
  return { photos, problem };
}

type PhotoReply = { results?: { ok: boolean; reason?: PhotoProblem }[] };

// The server checks new photos first. If it cannot, they are added anyway: the server checks them again before a listing is published.
export async function checkPhotos(found: NewPhoto[], perform: Perform) {
  try {
    const reply = (await perform('photoCheck', { photos: found.map(photo => photo.url) })) as PhotoReply | undefined;
    const results = reply?.results ?? [];
    const good: NewPhoto[] = [];
    const issues: string[] = [];
    found.forEach((photo, index) => {
      const result = results[index];
      if (result?.ok === false) issues.push(photoMessage(photo.name, result.reason || 'other'));
      else good.push(photo);
    });
    return { good, issues };
  } catch {
    return { good: found, issues: [] };
  }
}
