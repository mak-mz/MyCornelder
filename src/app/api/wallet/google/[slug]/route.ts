import { googleSaveDeps } from "@/modules/cards/wallet/google-deps";
import { googleSaveResponse } from "@/modules/cards/wallet/google-route";

/** "Add to Google Wallet" for the signed-in holder's card (see `googleSaveResponse`). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  return googleSaveResponse(slug, googleSaveDeps(request));
}
