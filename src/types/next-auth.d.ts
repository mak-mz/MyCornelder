import "next-auth";

declare module "next-auth" {
  interface Session {
    /** JWT issued-at (seconds), used to revoke sessions after a password change. */
    issuedAt?: number;
  }
}
