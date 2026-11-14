import type { NextAuthConfig } from "next-auth";

const EIGHT_HOURS_SECONDS = 8 * 60 * 60;
const ONE_HOUR_SECONDS = 60 * 60;

/**
 * Edge-safe Auth.js configuration (no database imports) shared between the
 * proxy and the full server configuration in `./index.ts`.
 */
export const authConfig = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: EIGHT_HOURS_SECONDS,
    updateAge: ONE_HOUR_SECONDS,
  },
  cookies: {
    sessionToken: {
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  callbacks: {
    jwt({ token, user }) {
      // Keep the token minimal: permissions are always re-read from the DB.
      if (user?.id) {
        return { ...token, sub: user.id };
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) {
        // `issuedAt` lets the DAL reject sessions created before a password change.
        const issuedAt = typeof token.iat === "number" ? token.iat : 0;
        return { ...session, issuedAt, user: { ...session.user, id: token.sub } };
      }
      return session;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
