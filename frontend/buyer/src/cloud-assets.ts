// Images hosted on Cloudinary. The app loads them over the network; nothing is bundled in the APK.
const base = 'https://res.cloudinary.com/mky0ebbx/image/upload';

/** Cloudinary resizes and picks the best format (f_auto) and quality (q_auto) for each device. */
export function cloudImage(path: string, width = 900, ratio = '16:10') {
  return `${base}/f_auto,q_auto,c_fill,w_${width},ar_${ratio}/${path}`;
}

export const cloudAssets = {
  investing: 'v1796624179/investing.jpg',
  house: 'v1796624127/house.jpg',
  apartments: 'v1796623850/appartments.webp',
} as const;
