/**
 * Prisma reads `DATABASE_URL`. Some hosts only set `POSTGRES_URL` or `PRISMA_DATABASE_URL`.
 */
export function ensureDatabaseUrl(): void {
  if (process.env.DATABASE_URL?.trim()) return;
  const fallback =
    process.env.PRISMA_DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  if (fallback) {
    process.env.DATABASE_URL = fallback;
  }
}
