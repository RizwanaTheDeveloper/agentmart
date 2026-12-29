// What the property screens show about a listing: its first picture and its status label. Pure, no UI.
import type { Item } from './model';

export type { Item };

// The first real picture of a listing. Videos are not shown as pictures.
export function photoOf(property: Item): string | undefined {
  const photos: unknown[] = Array.isArray(property.photos) ? property.photos : [];
  const first = photos.find((src): src is string => typeof src === 'string' && !!src && !src.startsWith('agentmart-video:'));
  if (first) return first;
  return typeof property.photo === 'string' && property.photo && !property.photo.startsWith('agentmart-video:') ? property.photo : undefined;
}

// The label on a card: the availability (Available, On hold, Sold...), or Draft when none is set.
export const badgeFor = (property: Item) => property.status || 'Draft';

// Whether the listing is public to buyers, worded as the web studio words it.
export const visibilityOf = (property: Item) => (property.published ? 'Published' : 'Private draft');
