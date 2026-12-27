import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { getJwtSecret } from '../../../shared/utils/jwt.utils';
import { NotificationResponseDto } from '../dto/notification-response.dto';

@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class NotificationGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(private readonly jwtService: JwtService) {}

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<{ sub?: number | string }>(
        token,
        { secret: getJwtSecret() },
      );
      const userId = Number(payload?.sub);
      if (!Number.isFinite(userId) || userId <= 0) {
        client.disconnect(true);
        return;
      }
      await client.join(this.roomForUser(userId));
    } catch {
      client.disconnect(true);
    }
  }

  emitToUser(userId: number, notification: NotificationResponseDto): void {
    this.server?.to(this.roomForUser(userId)).emit('notification:new', notification);
  }

  private roomForUser(userId: number): string {
    return `user:${userId}`;
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }

    return null;
  }
}
