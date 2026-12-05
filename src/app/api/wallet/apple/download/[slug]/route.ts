import { appleDownloadDeps } from "@/modules/cards/wallet/apple-deps";
import { appleDownloadResponse } from "@/modules/cards/wallet/apple-route";

/** "Add to Apple Wallet" for the signed-in holder's card (see `appleDownloadResponse`). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  return appleDownloadResponse(slug, appleDownloadDeps(request));
}
