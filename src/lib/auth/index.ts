import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { requestMeta, writeAudit } from "@/lib/audit";
import { authConfig } from "@/lib/auth/config";
import { loginSchema } from "@/lib/auth/login-schema";
import { verifyPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { loginRateLimiter } from "@/lib/rate-limit";

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;

export class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited";
}

export class AccountLockedSignin extends CredentialsSignin {
  code = "account_locked";
}

interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

async function registerFailedLogin(
  userId: string,
  previousFailures: number,
  now: Date,
): Promise<void> {
  const failedLogins = previousFailures + 1;
  const lockedUntil =
    failedLogins >= MAX_FAILED_LOGINS
      ? new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000)
      : null;
  await db.user.update({ where: { id: userId }, data: { failedLogins, lockedUntil } });
}

async function authenticate(
  rawCredentials: Partial<Record<string, unknown>>,
  request: Request,
): Promise<AuthenticatedUser | null> {
  const parsed = loginSchema.safeParse(rawCredentials);
  if (!parsed.success) return null;

  const { email, password } = parsed.data;
  const meta = requestMeta(request);
  const limiterKey = `${meta.ipAddress ?? "unknown"}:${email}`;

  if (!loginRateLimiter.check(limiterKey).allowed) {
    await writeAudit({ action: "auth.login.rate_limited", metadata: { email }, ...meta });
    throw new RateLimitedSignin();
  }

  const user = await db.user.findUnique({
    where: { email },
    include: { profile: { select: { displayName: true } } },
  });

  const now = new Date();
  if (user?.lockedUntil && user.lockedUntil > now) {
    await writeAudit({ actorId: user.id, action: "auth.login.locked", ...meta });
    throw new AccountLockedSignin();
  }

  const storedHash =
    user && user.status === "ACTIVE" && user.deletedAt === null
      ? user.passwordHash
      : null;
  const passwordOk = storedHash ? await verifyPassword(storedHash, password) : false;

  if (!user || !passwordOk) {
    if (user) await registerFailedLogin(user.id, user.failedLogins, now);
    await writeAudit({
      actorId: user?.id,
      action: "auth.login.failed",
      metadata: { email },
      ...meta,
    });
    return null;
  }

  await db.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now },
  });
  loginRateLimiter.reset(limiterKey);
  await writeAudit({ actorId: user.id, action: "auth.login.success", ...meta });

  return {
    id: user.id,
    email: user.email,
    name: user.profile?.displayName ?? user.email,
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "E-mail", type: "email" },
        password: { label: "Palavra-passe", type: "password" },
      },
      authorize: authenticate,
    }),
  ],
});
