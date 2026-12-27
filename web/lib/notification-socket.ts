import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL } from './api-client';

export function connectNotificationSocket(token: string): Socket {
  return io(`${API_BASE_URL}/notifications`, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
