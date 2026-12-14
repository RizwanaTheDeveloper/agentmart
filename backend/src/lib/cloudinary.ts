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
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  const data = await response.json().catch(() => ({})) as { secure_url?: unknown; error?: { message?: string } };
  if (!response.ok || typeof data.secure_url !== 'string') throw new Error(data.error?.message || `Cloudinary upload failed (${response.status}).`);
  return data.secure_url;
}

// A resized, automatically compressed version of a Cloudinary photo, for lists and cards.
export function sizedPhoto(url: string, width = 800) {
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
}
