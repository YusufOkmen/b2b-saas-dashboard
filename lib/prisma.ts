import { PrismaClient, Prisma } from "@prisma/client";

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

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
}

function isStaleClient(client: PrismaClient): boolean {
  if (!("blockedSlot" in client)) return true;
  // Recreate when schema adds fields the cached client was generated without.
  return !("timezone" in Prisma.TenantScalarFieldEnum);
}

const cached = globalForPrisma.__prisma;
if (cached && isStaleClient(cached)) {
  void cached.$disconnect();
  globalForPrisma.__prisma = undefined;
}

export const prisma: PrismaClient =
  globalForPrisma.__prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prisma = prisma;
}
