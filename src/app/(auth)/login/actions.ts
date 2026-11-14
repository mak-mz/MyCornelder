"use server";

import { AuthError } from "next-auth";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { signIn } from "@/lib/auth";
import { loginSchema } from "@/lib/auth/login-schema";
import { logger } from "@/lib/logger";

export type LoginErrorCode =
  "invalid_credentials" | "rate_limited" | "account_locked" | "generic";

export interface LoginState {
  error?: LoginErrorCode;
  /** Set on success: the form plays the welcome animation, then goes here. */
  redirectTo?: string;
}

/** Only allow same-origin relative redirects to avoid open-redirect abuse. */
function safeCallbackUrl(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function mapAuthError(error: AuthError): LoginErrorCode {
  const code = "code" in error ? (error as { code?: string }).code : undefined;
  if (code === "rate_limited") return "rate_limited";
  if (code === "account_locked") return "account_locked";
  if (error.type === "CredentialsSignin") return "invalid_credentials";
  return "generic";
}

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "invalid_credentials" };

  const redirectTo = safeCallbackUrl(formData.get("callbackUrl"));

  try {
    // No server redirect: the client shows the welcome animation first.
    await signIn("credentials", { ...parsed.data, redirect: false });
    return { redirectTo };
  } catch (error: unknown) {
    // `signIn` succeeds by throwing a Next.js redirect – it must propagate.
    if (isRedirectError(error)) throw error;
    if (error instanceof AuthError) return { error: mapAuthError(error) };

    logger.error("auth.login.unexpected", error);
    return { error: "generic" };
  }
}
