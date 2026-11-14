/** URL of an uploaded image or video (see /api/media/[id]). */
export function mediaUrl(id: string): string {
  return `/api/media/${encodeURIComponent(id)}`;
}
