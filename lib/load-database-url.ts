/**
 * Prisma schema reads env("DATABASE_URL"). Hosts often expose POSTGRES_URL or PRISMA_DATABASE_URL only.
 * Normalize before any Prisma module evaluates connections.
 */
if (!process.env.DATABASE_URL?.trim()) {
  const fallback =
    process.env.POSTGRES_URL?.trim() ||
    process.env.PRISMA_DATABASE_URL?.trim();
  if (fallback) {
    process.env.DATABASE_URL = fallback;
  }
}
