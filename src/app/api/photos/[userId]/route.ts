import { getCurrentUser } from "@/lib/auth/principal";
import { getProfilePhoto } from "@/modules/photos/service";

/**
 * Serves a profile photo to signed-in employees. URLs carry the photo version
 * (`?v=`), so a response can be cached until the photo changes.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
): Promise<Response> {
  if (!(await getCurrentUser())) return new Response(null, { status: 401 });

  const { userId } = await params;
  const photo = await getProfilePhoto(userId);
  if (!photo) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
