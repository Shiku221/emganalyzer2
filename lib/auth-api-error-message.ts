/**
 * Maps errors from auth API routes (login/register) to safe user-facing strings.
 * Prisma uses PrismaClientKnownRequestError with numeric `code` (e.g. P1001, P2021).
 */

export const AUTH_DB_UNAVAILABLE_MSG =
  'Cannot reach the database. In Vercel → Settings → Environment Variables, set DATABASE_URL for Production and redeploy.';

export const AUTH_SCHEMA_MISSING_MSG =
  'Database tables are missing. On your PC run: npx prisma db push — use the same DATABASE_URL as production (from Prisma Console). Then try login again.';

function prismaErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && /^P\d{4}$/.test(code) ? code : undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function errorConstructorName(error: unknown): string {
  if (error instanceof Error) return error.constructor?.name ?? '';
  return '';
}

/**
 * True when Prisma reports DB unreachable / URL invalid / env missing.
 */
function isDbUnreachable(error: unknown): boolean {
  const code = prismaErrorCode(error);
  if (code && ['P1000', 'P1001', 'P1002', 'P1003', 'P1013', 'P1017'].includes(code)) {
    return true;
  }

  const msg = errorMessage(error);
  const ctor = errorConstructorName(error);

  if (/PrismaClientInitializationError/i.test(ctor)) return true;

  return (
    /Can't reach database server|Server has closed the connection|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|getaddrinfo|DATABASE_URL|Environment variable not found:\s*DATABASE_URL/i.test(
      msg
    )
  );
}

/**
 * True when DB connects but expected tables/columns are missing (fresh DB, never pushed schema).
 */
function isSchemaMissing(error: unknown): boolean {
  const code = prismaErrorCode(error);
  if (code && ['P2021', 'P2010'].includes(code)) return true;
  return /does not exist in the current database|relation .* does not exist/i.test(errorMessage(error));
}

export function getAuthApiFailureMessage(
  error: unknown,
  genericFallback: string = 'Login failed'
): string {
  if (isDbUnreachable(error)) return AUTH_DB_UNAVAILABLE_MSG;
  if (isSchemaMissing(error)) return AUTH_SCHEMA_MISSING_MSG;
  return genericFallback;
}
