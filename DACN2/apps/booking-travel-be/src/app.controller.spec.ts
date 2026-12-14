import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { PrismaService } from './infrastructure/database/prisma.service';

describe('AppController', () => {
  let appController: AppController;
  const queryRaw = jest.fn();

  beforeEach(async () => {
    queryRaw.mockReset();
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: PrismaService,
          useValue: { $queryRaw: queryRaw },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('welcome', () => {
    it('returns the skeleton welcome payload', () => {
      expect(appController.welcome()).toEqual({
        name: 'Booking Travel API',
        message: 'Welcome! The API skeleton is running.',
      });
    });
  });

  it('returns readiness only when Postgres responds', async () => {
    queryRaw.mockResolvedValueOnce([{ result: 1 }]);
    await expect(appController.databaseHealth()).resolves.toEqual({
      status: 'ok',
    });

    queryRaw.mockRejectedValueOnce(new Error('Database unreachable'));
    await expect(appController.databaseHealth()).rejects.toMatchObject({
      status: 503,
    });
    expect(appController.health()).toEqual({ status: 'ok' });
  });
});
