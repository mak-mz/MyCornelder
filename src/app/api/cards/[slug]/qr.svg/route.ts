import { qrResponse } from "@/modules/cards/public-routes";
import { qrDeps } from "@/modules/cards/route-deps";

/** The card's QR code as SVG, for its holder and card issuers (see `qrResponse`). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  return qrResponse(slug, "svg", qrDeps(request));
}
