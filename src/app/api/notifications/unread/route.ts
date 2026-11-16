import { getCurrentUser } from "@/lib/auth/principal";
import { countUnread } from "@/modules/notifications/queries";

/**
 * Unread notification count for the signed-in employee. Polled by the top
 * bar every minute while the tab is visible (no Realtime by design).
 */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const count = await countUnread(user.id);
  return Response.json({ count }, { headers: { "Cache-Control": "private, no-store" } });
}
