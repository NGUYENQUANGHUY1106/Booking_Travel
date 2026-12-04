import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  FraudNoticeStatus,
  Prisma,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

const NOTICE_INTERVAL_MS = 30_000;
const MAX_ATTEMPTS = 5;

@Injectable()
export class FraudNoticeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FraudNoticeService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(
      () => void this.deliverPending(),
      NOTICE_INTERVAL_MS,
    );
    this.timer.unref();
    void this.deliverPending();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async eligibleRecipients(flagId: string) {
    const flag = await this.prisma.fraudFlag.findUnique({
      where: { id: flagId },
    });
    if (!flag) throw new NotFoundException('Không tìm thấy cảnh báo.');
    const userIds = new Set<string>();
    if (flag.bookingId) {
      const booking = await this.prisma.booking.findUnique({
        where: { id: flag.bookingId },
        select: { userId: true },
      });
      if (booking) {
        userIds.add(booking.userId);
      }
    } else if (flag.targetType === 'USER') {
      userIds.add(flag.targetId);
    }
    // Current rules concern a user's cross-hotel activity or private payment data.
    // None establishes an operational need to contact an Owner.
    return {
      users: [...userIds],
      owners: [] as string[],
    };
  }

  async preview(flagId: string, recipientId: string, purpose: string) {
    const normalizedPurpose = purpose.trim();
    if (normalizedPurpose.length < 10 || normalizedPurpose.length > 500)
      throw new BadRequestException(
        'Lý do liên hệ phải có từ 10 đến 500 ký tự.',
      );
    const eligible = await this.eligibleRecipients(flagId);
    const kind = eligible.users.includes(recipientId)
      ? 'USER'
      : eligible.owners.includes(recipientId)
        ? 'OWNER'
        : null;
    if (!kind)
      throw new BadRequestException(
        'Người nhận không liên quan đến hồ sơ này.',
      );
    const recipient = await this.prisma.user.findUnique({
      where: { id: recipientId },
      select: {
        id: true,
        fullName: true,
        role: true,
        status: true,
        isActive: true,
      },
    });
    if (
      !recipient?.isActive ||
      recipient.status !== UserStatus.ACTIVE ||
      (kind === 'OWNER' && recipient.role !== UserRole.HOTEL_OWNER)
    )
      throw new BadRequestException('Người nhận hiện không hợp lệ.');
    return {
      recipientId,
      recipientName: recipient.fullName,
      kind,
      title: 'Cần xác minh thông tin',
      body:
        kind === 'OWNER'
          ? 'Vui lòng liên hệ bộ phận hỗ trợ để xác minh thông tin vận hành chỗ ở của bạn.'
          : 'Vui lòng liên hệ bộ phận hỗ trợ để xác minh thông tin tài khoản hoặc đơn đặt phòng của bạn.',
      channel: 'IN_APP',
      purpose: normalizedPurpose,
    };
  }

  async deliverPending() {
    if (this.running) return;
    this.running = true;
    try {
      const notices = await this.prisma.fraudNotice.findMany({
        where: {
          status: { in: [FraudNoticeStatus.QUEUED, FraudNoticeStatus.FAILED] },
          nextAttemptAt: { lte: new Date() },
          attempts: { lt: MAX_ATTEMPTS },
        },
        orderBy: { createdAt: 'asc' },
        take: 50,
      });
      for (const notice of notices) {
        try {
          const valid = await this.isStillEligible(notice);
          if (!valid) {
            await this.prisma.fraudNotice.updateMany({
              where: { id: notice.id, status: { in: ['QUEUED', 'FAILED'] } },
              data: {
                status: FraudNoticeStatus.CANCELLED,
                errorCode: 'RECIPIENT_INELIGIBLE',
              },
            });
            continue;
          }
          await this.prisma.$transaction(async (tx) => {
            await tx.userNotification.upsert({
              where: { fraudNoticeId: notice.id },
              create: {
                userId: notice.recipientId,
                fraudNoticeId: notice.id,
                type: notice.eventType,
                title: notice.title,
                body: notice.body,
                data:
                  notice.eventType === 'FRAUD_ADMIN_ALERT'
                    ? { screen: 'fraud', caseId: notice.flagId }
                    : {},
              },
              update: {},
            });
            await tx.fraudNotice.update({
              where: { id: notice.id },
              data: {
                status: FraudNoticeStatus.SENT,
                sentAt: new Date(),
                errorCode: null,
              },
            });
          });
        } catch (error) {
          this.logger.warn(`Fraud notice delivery failed: ${notice.id}`);
          await this.prisma.fraudNotice.updateMany({
            where: { id: notice.id, status: { in: ['QUEUED', 'FAILED'] } },
            data: {
              status: FraudNoticeStatus.FAILED,
              failedAt: new Date(),
              attempts: { increment: 1 },
              nextAttemptAt: new Date(
                Date.now() +
                  Math.min(60 * 60_000, 30_000 * 2 ** notice.attempts),
              ),
              errorCode:
                error instanceof Prisma.PrismaClientKnownRequestError
                  ? error.code
                  : 'DELIVERY_ERROR',
            },
          });
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async isStillEligible(notice: {
    flagId: string;
    recipientId: string;
    eventType: string;
  }) {
    const user = await this.prisma.user.findUnique({
      where: { id: notice.recipientId },
      select: {
        role: true,
        status: true,
        isActive: true,
        adminProfile: { select: { permissions: true } },
      },
    });
    if (!user?.isActive || user.status !== UserStatus.ACTIVE) return false;
    if (notice.eventType === 'FRAUD_ADMIN_ALERT')
      return (
        user.role === UserRole.ADMIN &&
        Boolean(user.adminProfile?.permissions.includes('BOOKING_SUPPORT'))
      );
    const recipients = await this.eligibleRecipients(notice.flagId);
    return (
      recipients.users.includes(notice.recipientId) ||
      (user.role === UserRole.HOTEL_OWNER &&
        recipients.owners.includes(notice.recipientId))
    );
  }
}
