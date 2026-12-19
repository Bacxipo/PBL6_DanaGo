import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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

  beforeEach(() => {
    jwtService = { verifyAsync: jest.fn() };
    guard = new JwtAuthGuard(jwtService as unknown as JwtService);
  });

  it('ném UnauthorizedException khi thiếu header hoặc sai prefix Bearer', async () => {
    await expect(guard.canActivate(mockHttpContext().context)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(mockHttpContext('Basic abc').context)).rejects.toThrow(UnauthorizedException);
  });

  it('ném UnauthorizedException khi token không hợp lệ', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('invalid'));
    await expect(guard.canActivate(mockHttpContext('Bearer bad-token').context)).rejects.toThrow(UnauthorizedException);
  });

  it('gắn payload vào request.user và trả về true khi token hợp lệ', async () => {
    const payload = { sub: 1, role: 'USER' };
    jwtService.verifyAsync.mockResolvedValue(payload);
    const { context, request } = mockHttpContext('Bearer valid-token');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual(payload);
  });
});
