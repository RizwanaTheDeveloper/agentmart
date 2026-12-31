// Sorts notifications under day headings. Shared by the Buyer app and Seller Studio (app and web).
export type NoticeDay = 'Today' | 'Yesterday' | 'Earlier';

// The heading for a time, by the calendar day on this device. A time that cannot be read goes under Earlier.
export function noticeDay(at: string, now: number): NoticeDay {
  const time = Date.parse(at);
  if (!Number.isFinite(time)) return 'Earlier';
  const today = new Date(now);
  if (time >= new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) return 'Today';
  return time >= new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1).getTime() ? 'Yesterday' : 'Earlier';
}

// Keeps the order of the list; days with nothing in them are left out.
export function groupByDay<T extends { at: string }>(items: T[], now: number): { day: NoticeDay; items: T[] }[] {
  return (['Today', 'Yesterday', 'Earlier'] as const)
    .map(day => ({ day, items: items.filter(item => noticeDay(item.at, now) === day) }))
    .filter(group => group.items.length > 0);
}

// Under Today and Yesterday the time is enough; older notices show the date too. Empty when there is no date.
export function noticeTime(at: string, now: number, locale: string) {
  const time = Date.parse(at);
  if (!Number.isFinite(time)) return '';
  return new Date(time).toLocaleString(locale, noticeDay(at, now) === 'Earlier' ? { dateStyle: 'medium', timeStyle: 'short' } : { timeStyle: 'short' });
}
