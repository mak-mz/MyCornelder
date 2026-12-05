import { appleServiceDeps } from "@/modules/cards/wallet/apple-deps";
import { logMessages } from "@/modules/cards/wallet/apple-service";

/** Wallet reports problems with our passes. */
export async function POST(request: Request): Promise<Response> {
  return logMessages(request, appleServiceDeps(request));
}
