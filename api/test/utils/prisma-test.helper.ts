import { PrismaClient } from '@prisma/client';

export function assertTestDatabaseUrl(): void {
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('localhost:5433') && !url.includes('127.0.0.1:5433')) {
    throw new Error(
      `Refusing to reset non-test database. Expected localhost:5433, got: "${url}"`,
    );
  }
}

export async function resetDb(prisma: any): Promise<void> {
  assertTestDatabaseUrl();

  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  `;

  if (tables.length === 0) return;

  const quoted = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
}
