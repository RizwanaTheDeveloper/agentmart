import { CLOUDINARY_API_BASE } from '../config/external-services';

// Listing photos are stored on Cloudinary; the database keeps only their https addresses.
// Settings: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, or CLOUDINARY_URL=cloudinary://key:secret@cloud.
export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

export const dataPhotoPattern = /^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i;
export const cloudinaryPhotoPattern = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[A-Za-z0-9_\-./,]+$/;

export function cloudinaryFrom(env: Record<string, unknown>): CloudinaryConfig | undefined {
  const text = (key: string) => typeof env[key] === 'string' ? (env[key] as string).trim() : '';
  let cloudName = text('CLOUDINARY_CLOUD_NAME'), apiKey = text('CLOUDINARY_API_KEY'), apiSecret = text('CLOUDINARY_API_SECRET');
  const url = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(text('CLOUDINARY_URL'));
  if (url && !(cloudName && apiKey && apiSecret)) [apiKey, apiSecret, cloudName] = [url[1], url[2], url[3]];
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : undefined;
}

async function sha1(text: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)))).map(x => x.toString(16).padStart(2, '0')).join('');
}

// Uploads a data URL (or a public https image) and returns its permanent https address.
export async function uploadPhoto(config: CloudinaryConfig, file: string, folder: string): Promise<string> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = await sha1(`folder=${folder}&timestamp=${timestamp}${config.apiSecret}`);
  const form = new FormData();
  form.set('file', file); form.set('folder', folder); form.set('timestamp', timestamp); form.set('api_key', config.apiKey); form.set('signature', signature);
  const response = await fetch(`${CLOUDINARY_API_BASE}/${encodeURIComponent(config.cloudName)}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  const data = await response.json().catch(() => ({})) as { secure_url?: unknown; error?: { message?: string } };
  if (!response.ok || typeof data.secure_url !== 'string') throw new Error(data.error?.message || `Cloudinary upload failed (${response.status}).`);
  return data.secure_url;
}

// Deletes every photo and video stored under a folder, when the workspace that owns them is deleted.
export async function deleteCloudinaryFolder(config: CloudinaryConfig, folder: string): Promise<void> {
  for (const type of ['image', 'video']) {
    // Each call removes up to 1,000 files and says when there are more.
    for (let round = 0, more = true; more && round < 20; round++) {
      const response = await fetch(`${CLOUDINARY_API_BASE}/${encodeURIComponent(config.cloudName)}/resources/${type}/upload?prefix=${encodeURIComponent(folder + '/')}`, {
        method: 'DELETE', headers: { Authorization: 'Basic ' + btoa(`${config.apiKey}:${config.apiSecret}`) }, signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error(`Cloudinary could not delete the ${type} files (${response.status}).`);
      more = (await response.json() as { partial?: boolean }).partial === true;
    }
  }
}

// A resized, automatically compressed version of a Cloudinary photo, for lists and cards.
export function sizedPhoto(url: string, width = 800) {
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

// Property videos (up to 30 seconds) go straight from the seller's device to Cloudinary using a short-lived signature,
// because a video is far too large to travel inside the save request. The database keeps only the https address.
export const cloudinaryVideoPattern = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/video\/upload\/[A-Za-z0-9_\-./,]+$/;
export const MAX_VIDEO_SECONDS = 30;

export async function signVideoUpload(config: CloudinaryConfig, folder: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = await sha1(`folder=${folder}&timestamp=${timestamp}${config.apiSecret}`);
  return { cloudName: config.cloudName, apiKey: config.apiKey, folder, timestamp, signature };
}

// A phone-friendly MP4 (720 px wide, auto quality) and a still poster frame taken one second in.
export function sizedVideo(url: string) {
  return url.replace('/video/upload/', '/video/upload/f_mp4,vc_h264,q_auto,w_720,c_limit/').replace(/\.[a-z0-9]+$/i, '.mp4');
}
export function videoPoster(url: string) {
  return url.replace('/video/upload/', '/video/upload/so_1,f_jpg,q_auto,w_800,c_limit/').replace(/\.[a-z0-9]+$/i, '.jpg');
}

// Without Cloudinary, videos are kept in the server's own file storage (the same private store used for documents) and
// served back with range support. A saved video is then a token like "agentmart-video:<32 hex>.mp4".
export const MAX_STORED_VIDEO_BYTES = 25 * 1024 * 1024;
export const storedVideoPattern = /^agentmart-video:([a-f0-9]{32})\.(mp4|webm|mov)$/;
export const isVideoReference = (value: unknown) => typeof value === 'string' && (cloudinaryVideoPattern.test(value) || storedVideoPattern.test(value));
export const videoTypes: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };

// Recognises the real file type from its first bytes rather than trusting the label sent with it.
export function sniffVideo(bytes: Uint8Array): 'mp4' | 'webm' | 'mov' | null {
  if (bytes.length > 12 && String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp') return String.fromCharCode(...bytes.slice(8, 12)) === 'qt  ' ? 'mov' : 'mp4';
  if (bytes.length > 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'webm';
  return null;
}
export const videoKey = (id: string, ext: string) => `video/${id}.${ext}`;
