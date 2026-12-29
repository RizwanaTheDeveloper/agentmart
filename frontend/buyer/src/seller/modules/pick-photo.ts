// Chooses a profile photo and returns the same square, small JPEG the web page makes. Undefined if nothing was chosen.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export async function pickPhoto() {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return undefined;
  const side = Math.min(asset.width, asset.height);
  const image = await ImageManipulator.manipulate(asset.uri).crop({ originX: (asset.width - side) / 2, originY: (asset.height - side) / 2, width: side, height: side }).resize({ width: 256, height: 256 }).renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : undefined;
}
