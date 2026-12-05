import { vcardResponse } from "@/modules/cards/public-routes";
import { publicCardDeps } from "@/modules/cards/route-deps";

/** Public: the card's contact as a .vcf download (see `vcardResponse`). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  return vcardResponse(request, slug, publicCardDeps(request));
}
