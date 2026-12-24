/**
 * Web Storage turns managed event dates into strings. Restore only the
 * timestamp fields of the newly parsed item, never arbitrary ISO-like data.
 */
export function restoreEventDates<T>(item: T): T {
  if (!item || typeof item !== 'object' || !('events' in item) ||
    !item.events || typeof item.events !== 'object') return item;
  for (const event of Object.values(item.events)) {
    if (event && typeof event === 'object' && typeof event.at === 'string') {
      const date = new Date(event.at);
      if (Number.isFinite(date.getTime()) && date.toISOString() === event.at) event.at = date;
    }
  }
  return item;
}
