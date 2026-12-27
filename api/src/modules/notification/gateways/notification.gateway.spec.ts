import { JwtService } from '@nestjs/jwt';
import { Socket } from 'socket.io';
import { NotificationGateway } from './notification.gateway';

describe('NotificationGateway', () => {
  let gateway: NotificationGateway;
  let jwtService: { verifyAsync: jest.Mock };

  beforeEach(() => {
    jwtService = { verifyAsync: jest.fn() };
    gateway = new NotificationGateway(jwtService as unknown as JwtService);
  });

  function mockSocket(auth?: Record<string, any>, headers?: Record<string, any>) {
    return {
      handshake: { auth: auth || {}, headers: headers || {} },
      join: jest.fn().mockResolvedValue(undefined),
      disconnect: jest.fn(),
    } as unknown as Socket & { join: jest.Mock; disconnect: jest.Mock };
  }

  it('ngắt kết nối nếu thiếu token hoặc token không hợp lệ', async () => {
    const noTokenClient = mockSocket();
    await gateway.handleConnection(noTokenClient);
    expect(noTokenClient.disconnect).toHaveBeenCalledWith(true);

    jwtService.verifyAsync.mockRejectedValueOnce(new Error('bad token'));
    const badClient = mockSocket({ token: 'invalid' });
    await gateway.handleConnection(badClient);
    expect(badClient.disconnect).toHaveBeenCalledWith(true);
  });

  it('cho client join room user:<id> khi JWT hợp lệ', async () => {
    jwtService.verifyAsync.mockResolvedValueOnce({ sub: 42 });
    const client = mockSocket({ token: 'valid-jwt' });
    await gateway.handleConnection(client);
    expect(client.join).toHaveBeenCalledWith('user:42');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('emitToUser phát sự kiện notification:new tới đúng room', () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    (gateway as any).server = { to };

    const dto = {
      id: 1,
      userId: 42,
      type: 'SYSTEM',
      title: 'Test',
      content: 'Hello',
      isRead: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    gateway.emitToUser(42, dto as any);

    expect(to).toHaveBeenCalledWith('user:42');
    expect(emit).toHaveBeenCalledWith('notification:new', dto);
  });
});
