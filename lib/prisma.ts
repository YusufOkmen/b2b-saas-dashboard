import { PrismaClient } from "@prisma/client";

/**
 * Prisma client singleton.
 *
 * In development, Next.js hot-reload creates a new module scope on every
 * file change, which would otherwise open a new database connection each
 * time.  We attach the client to `globalThis` so that it survives HMR
 * cycles and only one connection pool is ever active.
 *
 * In production `globalThis.__prisma` is never set, so a fresh client is
 * created once when the server process starts.
 */
const globalForPrisma = globalThis as unknown as {
  __prisma: PrismaClient | undefined;
};

export const prisma: PrismaClient =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prisma = prisma;
}
