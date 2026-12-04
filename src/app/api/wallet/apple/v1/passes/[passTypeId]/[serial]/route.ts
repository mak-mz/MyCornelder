import { appleServiceDeps } from "@/modules/cards/wallet/apple-deps";
import { latestPass } from "@/modules/cards/wallet/apple-service";

/** Wallet fetches the current version of a pass. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ passTypeId: string; serial: string }> },
): Promise<Response> {
  return latestPass(await params, request, appleServiceDeps(request));
}
