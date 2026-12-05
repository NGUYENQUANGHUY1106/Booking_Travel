import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { RegisterDeviceTokenDto } from './dto/register-device-token.dto';

import { NotificationPreferencesDto } from './dto/notification-preferences.dto';

const DEFAULT_PREFERENCES = {
  dealsInApp: true,
  dealsPush: true,
  roomAlertsInApp: true,
  roomAlertsPush: true,
  chatInApp: true,
  chatPush: true,
};

function optionalGroup(type: string) {
  switch (type) {
    case 'PROMOTION':
    case 'MARKETING':
      return 'deals';
    case 'PRICE_DROP':
    case 'ROOM_AVAILABLE':
      return 'roomAlerts';
    case 'CHAT_MESSAGE':
      return 'chat';
    default:
      return null;
  }
}

type CreateNotificationInput = {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private async visibilityWhere(
    userId: string,
  ): Promise<Prisma.UserNotificationWhereInput> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, adminProfile: { select: { permissions: true } } },
    });
    return {
      userId,
      ...(user?.role === UserRole.ADMIN &&
      user.adminProfile?.permissions.includes('BOOKING_SUPPORT')
        ? {}
        : { type: { not: 'FRAUD_ADMIN_ALERT' } }),
    };
  }

  async list(userId: string) {
    const where = await this.visibilityWhere(userId);
    return this.prisma.userNotification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        data: true,
        readAt: true,
        createdAt: true,
      },
    });
  }

  async unreadCount(userId: string) {
    const where = await this.visibilityWhere(userId);
    const count = await this.prisma.userNotification.count({
      where: { ...where, readAt: null },
    });
    return { count };
  }

  async markRead(userId: string, notificationId: string) {
    const where = await this.visibilityWhere(userId);
    const notification = await this.prisma.userNotification.findFirst({
      where: { ...where, id: notificationId },
      select: { id: true },
    });
    if (!notification) throw new NotFoundException('Không tìm thấy thông báo.');
    return this.prisma.userNotification.update({
      where: { id: notification.id },
      data: { readAt: new Date() },
      select: { id: true, readAt: true },
    });
  }

  async readAll(userId: string) {
    const where = await this.visibilityWhere(userId);
    const result = await this.prisma.userNotification.updateMany({
      where: { ...where, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async registerDevice(userId: string, input: RegisterDeviceTokenDto) {
    const now = new Date();
    return this.prisma.pushDeviceToken.upsert({
      where: { token: input.token },
      create: {
        userId,
        token: input.token,
        platform: input.platform,
        enabled: true,
        lastRegisteredAt: now,
      },
      update: {
        userId,
        platform: input.platform,
        enabled: true,
        lastRegisteredAt: now,
      },
    });
  }

  async revokeDevice(userId: string, token: string) {
    const result = await this.prisma.pushDeviceToken.updateMany({
      where: { userId, token },
      data: { enabled: false },
    });
    return { revoked: result.count > 0 };
  }

  async preferences(userId: string) {
    return (
      (await this.prisma.notificationPreference.findUnique({
        where: { userId },
        select: DEFAULT_PREFERENCES,
      })) ?? DEFAULT_PREFERENCES
    );
  }

  async updatePreferences(userId: string, input: NotificationPreferencesDto) {
    await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
    return this.preferences(userId);
  }

  async notificationChannels(userId: string, type: string) {
    const group = optionalGroup(type);
    if (!group) return { inApp: true, push: true };

    const preferences = await this.preferences(userId);
    return {
      inApp: preferences[`${group}InApp`],
      push: preferences[`${group}Push`],
    };
  }

  async createNotification(input: CreateNotificationInput) {
    const channels = await this.notificationChannels(input.userId, input.type);
    const notification = channels.inApp
      ? await this.prisma.userNotification.create({
          data: {
            userId: input.userId,
            type: input.type,
            title: input.title,
            body: input.body,
            data:
              input.data === undefined
                ? undefined
                : (input.data as Prisma.InputJsonValue),
          },
        })
      : null;
    if (channels.push)
      await this.sendExpoPush(
        input.userId,
        input.title,
        input.body,
        input.data,
      );
    return notification;
  }

  async sendExpoPush(
    userId: string,
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ) {
    const devices = await this.prisma.pushDeviceToken.findMany({
      where: { userId, enabled: true },
      select: { token: true },
    });
    if (!devices.length) return false;

    const messages = devices
      .filter(({ token }) => /^ExpoPushToken\[.+\]$/.test(token))
      .map(({ token }) => ({
        to: token,
        sound: 'default',
        title,
        body,
        data: data ?? {},
      }));
    if (!messages.length) return false;

    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        signal: AbortSignal.timeout(8_000),
        method: 'POST',
        headers: {
          accept: 'application/json',
          'accept-encoding': 'gzip, deflate',
          'content-type': 'application/json',
        },
        body: JSON.stringify(messages),
      });
      if (!response.ok) return false;
      const result = (await response.json()) as {
        data?: { status?: string }[];
      };
      return (
        Array.isArray(result.data) &&
        result.data.some((ticket) => ticket.status === 'ok')
      );
    } catch {
      // Push là kênh tối ưu: notification in-app đã được lưu trước và vẫn hoạt động.
      return false;
    }
  }
}
