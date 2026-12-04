import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { DatabaseModule } from '../src/infrastructure/database/database.module';
import { AdminModule } from '../src/modules/admin/admin.module';
import { AnalyticsModule } from '../src/modules/analytics/analytics.module';

describe('ST-ADM-10 protected analytics and audit endpoints', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  const users = {
    admin: { role: UserRole.ADMIN, permissions: ['BOOKING_SUPPORT'] },
    unprivileged: { role: UserRole.ADMIN, permissions: [] },
    owner: { role: UserRole.HOTEL_OWNER, permissions: [] },
    guest: { role: UserRole.USER, permissions: [] },
  };
  const empty = () => ({ findMany: jest.fn().mockResolvedValue([]) });
  const prisma = {
    user: {
      findUnique: jest.fn(
        ({ where }: { where: { id: keyof typeof users } }) => {
          const user = users[where.id];
          return Promise.resolve(
            user
              ? {
                  id: where.id,
                  role: user.role,
                  status: 'ACTIVE',
                  isActive: true,
                  adminProfile: { permissions: user.permissions },
                }
              : null,
          );
        },
      ),
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 'admin' }, { id: 'unprivileged' }]),
    },
    authSession: {
      findFirst: jest.fn().mockResolvedValue({
        revokedAt: null,
        expiresAt: new Date(Date.now() + 3600000),
      }),
    },
    hotel: { groupBy: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    adminAuditEvent: empty(),
    adminUserAudit: empty(),
    ownerApplicationAudit: empty(),
    hotelSubmissionAudit: empty(),
    hotelRestrictionAudit: empty(),
    reportModerationAction: empty(),
    reviewActionAudit: empty(),
    refundEvent: empty(),
    fraudFlagEvent: empty(),
    fraudDetectorConfigEvent: empty(),
    platformVoucherAudit: empty(),
  };
  const bearer = (id: keyof typeof users) =>
    `Bearer ${jwt.sign({ sub: id, sessionId: `session-${id}` })}`;

  beforeAll(async () => {
    process.env.SKIP_DATABASE_CONNECT = 'true';
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ auth: { accessSecret: 'test-access-secret' } })],
        }),
        DatabaseModule,
        AdminModule,
        AnalyticsModule,
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => app?.close());

  for (const path of ['/api/admin/analytics', '/api/admin/audit-log']) {
    it(`${path} requires a privileged Admin session`, async () => {
      await request(app.getHttpServer()).get(path).expect(401);
      for (const id of ['owner', 'guest', 'unprivileged'] as const)
        await request(app.getHttpServer())
          .get(path)
          .set('Authorization', bearer(id))
          .expect(403);
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', bearer('admin'))
        .expect(200);
    });
  }
});
