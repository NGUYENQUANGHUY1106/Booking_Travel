import { Logger, OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { UserRole, UserStatus } from '@prisma/client';
import type { Namespace, Socket } from 'socket.io';
import { PrismaService } from '../../infrastructure/database/prisma.service';

type AdminSocket = Omit<Socket, 'data'> & {
  data: { adminId?: string; sessionId?: string };
};

// FraudFlagEvent is the durable transaction log. Each API process relays committed
// events to its own connected clients; reconnect always refreshes from the API.
@WebSocketGateway({
  namespace: '/fraud',
  cors: { origin: true, credentials: true },
})
export class FraudGateway implements OnGatewayInit, OnModuleDestroy {
  @WebSocketServer() private server!: Namespace;
  private readonly logger = new Logger(FraudGateway.name);
  private timer?: NodeJS.Timeout;
  private cursorTime = new Date();
  private cursorId = '';
  private polling = false;
  private lastAuthCheck = 0;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Namespace) {
    server.use((socket, next) => {
      void this.authenticate(socket as AdminSocket).then(
        () => next(),
        () =>
          next(new Error('Cần access token Admin hợp lệ để nhận cảnh báo.')),
      );
    });
    this.timer = setInterval(() => void this.publishCommitted(), 2_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async authenticate(socket: AdminSocket) {
    const token = (socket.handshake.auth as { token?: unknown }).token;
    if (typeof token !== 'string' || !token) throw new Error('token');
    const payload = await this.jwt.verifyAsync<{
      sub?: string;
      sessionId?: string;
    }>(token);
    if (!payload.sub || !payload.sessionId) throw new Error('payload');
    const [user, session] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          role: true,
          status: true,
          isActive: true,
          adminProfile: { select: { permissions: true } },
        },
      }),
      this.prisma.authSession.findFirst({
        where: {
          id: payload.sessionId,
          userId: payload.sub,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      }),
    ]);
    if (
      !session ||
      !user?.isActive ||
      user.status !== UserStatus.ACTIVE ||
      user.role !== UserRole.ADMIN ||
      !user.adminProfile?.permissions.includes('BOOKING_SUPPORT')
    )
      throw new Error('permission');
    socket.data.adminId = payload.sub;
    socket.data.sessionId = payload.sessionId;
  }

  private async publishCommitted() {
    if (this.polling) return;
    this.polling = true;
    try {
      // A revoked session or expired JWT must lose the stream even while no
      // new case events are being created.
      if (Date.now() - this.lastAuthCheck > 30_000) {
        this.lastAuthCheck = Date.now();
        const connected = [...this.server.sockets.values()];
        await Promise.all(
          connected.map(async (socket) => {
            try {
              await this.authenticate(socket as AdminSocket);
            } catch {
              socket.disconnect(true);
            }
          }),
        );
      }
      for (let batch = 0; batch < 10; batch++) {
        const events = await this.prisma.fraudFlagEvent.findMany({
          where: {
            OR: [
              { createdAt: { gt: this.cursorTime } },
              { createdAt: this.cursorTime, id: { gt: this.cursorId } },
            ],
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take: 100,
          select: {
            id: true,
            flagId: true,
            action: true,
            createdAt: true,
            flag: { select: { revision: true, severity: true, status: true } },
          },
        });
        if (!events.length) break;
        const sockets = await this.server.fetchSockets();
        const adminIds = [
          ...new Set(
            sockets
              .map((socket) => (socket.data as AdminSocket['data']).adminId)
              .filter((id): id is string => Boolean(id)),
          ),
        ];
        const admins = await this.prisma.user.findMany({
          where: {
            id: { in: adminIds },
            role: UserRole.ADMIN,
            isActive: true,
            status: UserStatus.ACTIVE,
            adminProfile: { permissions: { has: 'BOOKING_SUPPORT' } },
          },
          select: { id: true },
        });
        const allowed = new Set(admins.map((admin) => admin.id));
        const sessions = await this.prisma.authSession.findMany({
          where: {
            userId: { in: adminIds },
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: { id: true },
        });
        const activeSessions = new Set(sessions.map((session) => session.id));
        for (const event of events) {
          for (const socket of sockets) {
            const data = socket.data as AdminSocket['data'];
            if (
              !data.adminId ||
              !allowed.has(data.adminId) ||
              !data.sessionId ||
              !activeSessions.has(data.sessionId)
            ) {
              socket.disconnect(true);
              continue;
            }
            socket.emit('fraud:changed', {
              eventId: event.id,
              caseId: event.flagId,
              version: event.flag.revision,
              changeType:
                event.action === 'DETECTED' ? 'CREATED' : event.action,
              severity: event.flag.severity,
              status: event.flag.status,
              occurredAt: event.createdAt.toISOString(),
            });
          }
          this.cursorTime = event.createdAt;
          this.cursorId = event.id;
        }
        if (events.length < 100) break;
      }
    } catch (error) {
      this.logger.warn(
        `Could not relay fraud changes: ${error instanceof Error ? error.name : 'UNKNOWN'}`,
      );
    } finally {
      this.polling = false;
    }
  }
}
