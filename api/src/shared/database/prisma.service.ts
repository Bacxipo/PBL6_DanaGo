import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const DEFAULT_CONNECTION_LIMIT = 5;

// Prisma mặc định mở tới (2 x số CPU + 1) kết nối. Trên máy nhiều lõi, con số này vượt giới hạn
// kết nối của Supabase pooler, làm một số yêu cầu đồng thời lỗi "Can't reach database server".
// Nếu DATABASE_URL chưa khai báo connection_limit thì đặt mặc định (đổi được qua PRISMA_CONNECTION_LIMIT).
export function withConnectionLimit(databaseUrl: string | undefined): string | undefined {
  if (!databaseUrl) return databaseUrl;
  try {
    const url = new URL(databaseUrl);
    if (!url.searchParams.has('connection_limit')) {
      const limit = Number(process.env.PRISMA_CONNECTION_LIMIT) || DEFAULT_CONNECTION_LIMIT;
      url.searchParams.set('connection_limit', String(limit));
    }
    return url.toString();
  } catch {
    return databaseUrl;
  }
}

@Injectable()
export class PrismaService extends (PrismaClient as any) implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ datasources: { db: { url: withConnectionLimit(process.env.DATABASE_URL) } } });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
