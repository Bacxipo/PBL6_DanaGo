import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma.service';
import { JwtAuthGuard } from './jwt-auth.guard';

function mockHttpContext(authorization?: string) {
  const request: Record<string, any> = {
    headers: authorization ? { authorization } : {},
  };
  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
  return { context, request };
}

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: { verifyAsync: jest.Mock };
  let findUnique: jest.Mock;

  beforeEach(() => {
    jwtService = { verifyAsync: jest.fn() };
    findUnique = jest.fn().mockResolvedValue({ status: 'ACTIVE', role: 'USER' });
    const prisma = { user: { findUnique } } as unknown as PrismaService;
    guard = new JwtAuthGuard(jwtService as unknown as JwtService, prisma);
  });

  it('ném UnauthorizedException khi thiếu header hoặc sai prefix Bearer', async () => {
    await expect(guard.canActivate(mockHttpContext().context)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(mockHttpContext('Basic abc').context)).rejects.toThrow(UnauthorizedException);
  });

  it('ném UnauthorizedException khi token không hợp lệ', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('invalid'));
    await expect(guard.canActivate(mockHttpContext('Bearer bad-token').context)).rejects.toThrow(UnauthorizedException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('gắn payload vào request.user và trả về true khi token hợp lệ', async () => {
    const payload = { sub: 1, role: 'USER' };
    jwtService.verifyAsync.mockResolvedValue(payload);
    const { context, request } = mockHttpContext('Bearer valid-token');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual(payload);
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 1 } }));
  });

  it('chặn phiên đang dùng khi tài khoản đã bị khóa (401)', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 1, role: 'USER' });
    findUnique.mockResolvedValue({ status: 'LOCKED', role: 'USER' });
    const { context, request } = mockHttpContext('Bearer still-valid');

    await expect(guard.canActivate(context)).rejects.toThrow('Tài khoản đã bị khóa');
    expect(request.user).toBeUndefined();
  });

  it('chặn khi tài khoản không còn tồn tại (401)', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 99, role: 'USER' });
    findUnique.mockResolvedValue(null);
    await expect(guard.canActivate(mockHttpContext('Bearer valid').context)).rejects.toThrow(UnauthorizedException);
  });

  it('dùng vai trò hiện tại trong DB thay cho vai trò cũ trong token', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 5, role: 'ADMIN' });
    findUnique.mockResolvedValue({ status: 'ACTIVE', role: 'USER' });
    const { context, request } = mockHttpContext('Bearer old-admin-token');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user.role).toBe('USER');
  });
});
