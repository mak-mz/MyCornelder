import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { StorageNotConfiguredError } from "@/lib/storage";
import { can } from "@/modules/authorization/policy";
import { issueDownloadUrl } from "@/modules/documents/service";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

/**
 * GET /documents/:slug/download?v=N
 * Authorises on the server, logs sensitive access, then redirects to a
 * 60-second signed URL. The storage key is never exposed.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user || !can(user.principal, "documents:view")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { slug } = await context.params;
  const rawVersion = request.nextUrl.searchParams.get("v");
  const versionNumber = rawVersion ? Number.parseInt(rawVersion, 10) : null;
  if (rawVersion && (!Number.isInteger(versionNumber) || (versionNumber ?? 0) < 1)) {
    return NextResponse.json({ error: "invalid_version" }, { status: 400 });
  }

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip");

  try {
    const url = await issueDownloadUrl(user.principal, slug, versionNumber, ipAddress);
    if (!url) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.redirect(url, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error: unknown) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: "storage_not_configured" }, { status: 503 });
    }
    logger.error("documents.download_failed", error, { slug });
    return NextResponse.json({ error: "download_failed" }, { status: 500 });
  }
}
