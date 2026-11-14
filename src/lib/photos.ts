/**
 * URL of a user's profile photo, or null when they have none. `photoKey` is the
 * photo's version, so a new upload gets a new URL and bypasses browser caches.
 */
export function profilePhotoUrl(
  userId: string,
  photoKey: string | null | undefined,
): string | null {
  if (!photoKey) return null;
  return `/api/photos/${encodeURIComponent(userId)}?v=${encodeURIComponent(photoKey)}`;
}
