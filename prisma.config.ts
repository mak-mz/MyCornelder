import "dotenv/config";
import { defineConfig } from "prisma/config";
import { resolveDatabaseUrls } from "./src/lib/database-url";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Direct (non-pooled) connection used by `prisma migrate`. Empty when unset,
    // so `prisma generate` still works; migrate then reports the missing URL.
    url: resolveDatabaseUrls().direct ?? "",
  },
});
