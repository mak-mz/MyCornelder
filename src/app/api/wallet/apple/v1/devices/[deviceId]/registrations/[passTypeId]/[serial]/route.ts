import { appleServiceDeps } from "@/modules/cards/wallet/apple-deps";
import { registerDevice, unregisterDevice } from "@/modules/cards/wallet/apple-service";

/** Wallet registers (POST) or drops (DELETE) an iPhone for a pass's update pushes. */
type Context = {
  params: Promise<{ deviceId: string; passTypeId: string; serial: string }>;
};

export async function POST(request: Request, { params }: Context): Promise<Response> {
  return registerDevice(await params, request, appleServiceDeps(request));
}

export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  return unregisterDevice(await params, request, appleServiceDeps(request));
}
