import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { NotificationRepository } from '../repositories/notification.repository';

export interface FcmPushPayload {
  title: string;
  body: string;
  type?: string;
  referenceType?: string | null;
  referenceId?: number | null;
  notificationId?: number;
}

@Injectable()
export class FcmService implements OnModuleInit {
  private readonly logger = new Logger(FcmService.name);
  private enabled = false;

  constructor(private readonly notificationRepository: NotificationRepository) {}

  onModuleInit() {
    if (admin.apps.length > 0) {
      this.enabled = true;
      return;
    }

    const serviceAccount = this.resolveServiceAccount();
    if (!serviceAccount) {
      this.logger.warn(
        'Chưa cấu hình biến môi trường Firebase (FIREBASE_SERVICE_ACCOUNT_JSON hoặc FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY) — tạm tắt gửi FCM Push.',
      );
      return;
    }

    try {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      this.enabled = true;
      this.logger.log('Đã khởi tạo Firebase Admin SDK (FCM Push sẵn sàng).');
    } catch (err: any) {
      this.logger.error(`Khởi tạo Firebase Admin thất bại: ${err?.message || err}`);
    }
  }

  private resolveServiceAccount(): admin.ServiceAccount | null {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawJson) {
      try {
        const decoded = rawJson.startsWith('{')
          ? rawJson
          : Buffer.from(rawJson, 'base64').toString('utf8');
        const parsed = JSON.parse(decoded);
        if (parsed.private_key && typeof parsed.private_key === 'string') {
          parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
        }
        return parsed as admin.ServiceAccount;
      } catch (err: any) {
        this.logger.error(`FIREBASE_SERVICE_ACCOUNT_JSON không hợp lệ: ${err?.message || err}`);
      }
    }

    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
    if (projectId && clientEmail && privateKey) {
      return { projectId, clientEmail, privateKey };
    }

    return null;
  }

  async sendToUser(userId: number, payload: FcmPushPayload): Promise<void> {
    await this.sendToUsers([userId], payload);
  }

  async sendToUsers(userIds: number[], payload: FcmPushPayload): Promise<void> {
    if (!this.enabled || userIds.length === 0) return;

    try {
      const uniqueIds = Array.from(new Set(userIds));
      const tokens = await this.notificationRepository.findDeviceTokensByUserIds(uniqueIds);
      if (tokens.length === 0) return;

      const data: Record<string, string> = {
        type: payload.type || 'SYSTEM',
        referenceType: payload.referenceType || '',
        referenceId: payload.referenceId != null ? String(payload.referenceId) : '',
        notificationId: payload.notificationId != null ? String(payload.notificationId) : '',
      };

      const invalidTokens: string[] = [];
      const chunkSize = 500;

      for (let i = 0; i < tokens.length; i += chunkSize) {
        const chunk = tokens.slice(i, i + chunkSize);
        const response = await admin.messaging().sendEachForMulticast({
          tokens: chunk,
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data,
          android: {
            priority: 'high',
            notification: {
              channelId: 'danago_high_importance',
              sound: 'default',
            },
          },
          apns: {
            payload: {
              aps: {
                sound: 'default',
              },
            },
          },
        });

        response.responses.forEach((res, idx) => {
          if (!res.success) {
            const code = res.error?.code;
            if (
              code === 'messaging/registration-token-not-registered' ||
              code === 'messaging/invalid-registration-token'
            ) {
              invalidTokens.push(chunk[idx]);
            }
          }
        });
      }

      if (invalidTokens.length > 0) {
        await this.notificationRepository.deleteDeviceTokens(invalidTokens);
      }
    } catch (err: any) {
      this.logger.warn(`Gửi FCM Push thất bại: ${err?.message || err}`);
    }
  }
}
