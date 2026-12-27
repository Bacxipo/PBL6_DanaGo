import { UserStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

export const LOCKED_ACCOUNT_MESSAGE = 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.';
export const MISSING_ACCOUNT_MESSAGE = 'Tài khoản không còn tồn tại. Vui lòng đăng nhập lại.';

export type SessionCheck =
  | { ok: true; user: Record<string, any> }
  | { ok: false; reason: string };

// JWT là stateless: token đã cấp vẫn hợp lệ tới khi hết hạn. Vì vậy mỗi request đọc lại
// trạng thái + vai trò trong DB, để khóa tài khoản / đổi vai trò có hiệu lực ngay với phiên đang dùng.
export async function checkSessionUser(prisma: PrismaService, payload: Record<string, any>): Promise<SessionCheck> {
  const userId = Number(payload?.sub);
  if (!Number.isInteger(userId) || userId <= 0) return { ok: false, reason: MISSING_ACCOUNT_MESSAGE };

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true, role: true } });
  if (!user) return { ok: false, reason: MISSING_ACCOUNT_MESSAGE };
  if (user.status === UserStatus.LOCKED) return { ok: false, reason: LOCKED_ACCOUNT_MESSAGE };

  // Vai trò lấy theo DB, không tin vai trò cũ trong token
  return { ok: true, user: { ...payload, role: user.role } };
}
