import { getCurrentUser } from "@/lib/auth/principal";
import { getMediaForServing } from "@/modules/media/service";

const RANGE = /^bytes=(\d*)-(\d*)$/;

/**
 * Serves uploaded media. Public assets (login slides) need no session; the
 * rest do. Supports byte ranges, which Safari requires for video playback.
 * Asset ids are never reused, so responses are cached for a year.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const media = await getMediaForServing(id);
  if (!media) return new Response(null, { status: 404 });
  if (!media.isPublic && !(await getCurrentUser())) {
    return new Response(null, { status: 401 });
  }

  const headers = {
    "Content-Type": media.mimeType,
    "Cache-Control": `${media.isPublic ? "public" : "private"}, max-age=31536000, immutable`,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  };
  const total = media.data.byteLength;
  const match = RANGE.exec(request.headers.get("range") ?? "");
  if (!match) {
    return new Response(new Uint8Array(media.data), {
      headers: { ...headers, "Content-Length": String(total) },
    });
  }

  const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${total}` },
    });
  }
  return new Response(new Uint8Array(media.data.subarray(start, end + 1)), {
    status: 206,
    headers: {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Content-Length": String(end - start + 1),
    },
  });
}
