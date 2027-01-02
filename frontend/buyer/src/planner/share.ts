// Sends the design picture (made by DesignCard) with the summary text, the way each platform allows:
//   web: the browser's share sheet with the image file, or a download when the browser cannot share files;
//   iOS: the system share sheet with the image and the text together;
//   Android: the system share sheet with the image (Android's sheet takes one file, so the picture carries the details).
import { Platform, Share } from 'react-native';

export type ShareResult = 'shared' | 'downloaded' | 'text';

// Text that goes with the picture: the summary, then an invitation to the app.
export const PROMO = 'Plan your own home free with the iSmart Realty app: Vastu layout, 2D & 3D design and budget in minutes. iSmart Realty · Real Estate. All in One.';

const fileName = (title: string, ending = '-iSmart-Realty.jpg') => `${title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'home-design'}${ending}`;

export async function shareDesign(dataUrl: string, title: string, message: string): Promise<ShareResult> {
  // The picture is a JPEG; the Vastu report is a PDF.
  const pdf = dataUrl.startsWith('data:application/pdf'), type = pdf ? 'application/pdf' : 'image/jpeg', name = fileName(title, pdf ? '-Vastu-report.pdf' : undefined), base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  if (Platform.OS === 'web') {
    const blob = await (await fetch(dataUrl)).blob(), file = new globalThis.File([blob], name, { type });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    // A report is for keeping: it is downloaded.
    if (!pdf && nav.share && nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], title, text: message }); return 'shared'; }
      catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return 'shared'; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return 'downloaded';
  }
  const { File, Paths } = await import('expo-file-system');
  const out = new File(Paths.cache, name);
  out.create({ overwrite: true });
  await out.write(base64, { encoding: 'base64' });
  if (Platform.OS === 'ios') { await Share.share({ url: out.uri, message, title }); return 'shared'; }
  // expo-sharing is a native module: an app build made before it was added cannot share files, so the text goes instead.
  try {
    const Sharing = await import('expo-sharing');
    if (await Sharing.isAvailableAsync()) { await Sharing.shareAsync(out.uri, { mimeType: type, ...(pdf ? { UTI: 'com.adobe.pdf' } : {}), dialogTitle: title }); return 'shared'; }
  } catch { /* fall through to the text */ }
  await Share.share({ message, title });
  return 'text';
}
