import { photoResponse } from "@/modules/cards/public-routes";
import { publicCardDeps } from "@/modules/cards/route-deps";

/** Public: the holder's photo while the card is visible (see `photoResponse`). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  return photoResponse(request, slug, publicCardDeps(request));
}
