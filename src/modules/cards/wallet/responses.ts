/** Small responses shared by the wallet route handlers. Never cached. */

export function plain(status: number, text: string): Response {
  return new Response(text, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

export function seeOther(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store" },
  });
}

/** Back to "My card" with a notice (`wallet=unavailable|failed`). */
export const backToMyCard = (notice: "unavailable" | "failed"): Response =>
  seeOther(`/profile/card?wallet=${notice}`);
