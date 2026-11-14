import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

/**
 * Private object storage on Supabase Storage. Buckets are private; the app is
 * the only principal (service role) and issues short-lived signed URLs after
 * its own authorisation checks. Keys are never exposed as public URLs.
 */
export type Bucket = "documents" | "media";

export const SIGNED_URL_TTL_SECONDS = 60;

export class StorageNotConfiguredError extends Error {
  constructor() {
    super("Object storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
    this.name = "StorageNotConfiguredError";
  }
}

let client: SupabaseClient | null | undefined;

function getClient(): SupabaseClient {
  if (client !== undefined) {
    if (client === null) throw new StorageNotConfiguredError();
    return client;
  }
  const env = getEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    client = null;
    throw new StorageNotConfiguredError();
  }
  client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export function isStorageConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function uploadObject(
  bucket: Bucket,
  key: string,
  body: ArrayBuffer | Uint8Array | Blob,
  contentType: string,
): Promise<void> {
  const { error } = await getClient()
    .storage.from(bucket)
    .upload(key, body, { contentType, upsert: false });
  if (error) {
    logger.error("storage.upload_failed", error, { bucket, key });
    throw new Error("Upload failed");
  }
}

export async function createSignedDownloadUrl(
  bucket: Bucket,
  key: string,
  fileName: string,
  ttlSeconds = SIGNED_URL_TTL_SECONDS,
): Promise<string> {
  const { data, error } = await getClient()
    .storage.from(bucket)
    .createSignedUrl(key, ttlSeconds, { download: fileName });
  if (error || !data) {
    logger.error("storage.sign_failed", error, { bucket, key });
    throw new Error("Could not sign download URL");
  }
  return data.signedUrl;
}

export async function deleteObject(bucket: Bucket, key: string): Promise<void> {
  const { error } = await getClient().storage.from(bucket).remove([key]);
  if (error) {
    logger.error("storage.delete_failed", error, { bucket, key });
    throw new Error("Delete failed");
  }
}
