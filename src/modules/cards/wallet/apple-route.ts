import type { LogError } from "../public-routes";
import { toPublicCard } from "../view";
import type { ApplePassCard, ApplePassSettings } from "./apple-pass";
import { backToMyCard, plain } from "./responses";

/**
 * `/api/wallet/apple/download/[slug]`: "Add to Apple Wallet" for the holder's
 * own, published card. Answers with the signed `.pkpass`, which Safari hands
 * to Wallet. I/O is passed in, as for the public card routes.
 */

export interface AppleDownloadDeps {
  /** Null while the pass type, certificates or token secret are not set. */
  settings: ApplePassSettings | null;
  isEnabled(): Promise<boolean>;
  /** `Sec-Fetch-Site: cross-site`: another site sent the browser here. */
  crossSite: boolean;
  currentUserId(): Promise<string | null>;
  findOwnCard(userId: string): Promise<ApplePassCard | null>;
  renderPass(card: ApplePassCard): Promise<Buffer>;
  logError: LogError;
}

export const PKPASS_TYPE = "application/vnd.apple.pkpass";
const FILE_NAME = "cornelder-card.pkpass";

export async function appleDownloadResponse(
  slug: string,
  deps: AppleDownloadDeps,
): Promise<Response> {
  if (!deps.settings || !(await deps.isEnabled())) return plain(404, "Not found");
  if (deps.crossSite) return plain(403, "Forbidden");
  const userId = await deps.currentUserId();
  if (!userId) return plain(401, "Sign in first");
  const card = await deps.findOwnCard(userId);
  if (!card || card.record.slug !== slug) return plain(404, "Not found");
  if (!toPublicCard(card.record, card.locale)) return backToMyCard("unavailable");

  try {
    const pkpass = await deps.renderPass(card);
    return new Response(new Uint8Array(pkpass), {
      status: 200,
      headers: {
        "content-type": PKPASS_TYPE,
        "content-disposition": `attachment; filename="${FILE_NAME}"`,
        "cache-control": "no-store",
      },
    });
  } catch (error: unknown) {
    deps.logError("cards.apple_wallet_download_failed", error, { cardId: card.id });
    return backToMyCard("failed");
  }
}
