import { appleServiceDeps } from "@/modules/cards/wallet/apple-deps";
import { listUpdatedPasses } from "@/modules/cards/wallet/apple-service";

/** Wallet asks which of an iPhone's passes changed since its last check. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ deviceId: string; passTypeId: string }> },
): Promise<Response> {
  return listUpdatedPasses(await params, request, appleServiceDeps(request));
}
