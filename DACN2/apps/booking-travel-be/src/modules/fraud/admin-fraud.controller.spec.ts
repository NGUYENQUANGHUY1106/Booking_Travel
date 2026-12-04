import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AdminFraudController } from './admin-fraud.controller';

describe('Admin fraud access', () => {
  const guard = new RolesGuard(new Reflector());
  const contextFor = (
    role: UserRole,
    method: keyof AdminFraudController,
  ): ExecutionContext =>
    ({
      getClass: () => AdminFraudController,
      getHandler: () =>
        AdminFraudController.prototype[method].bind(
          AdminFraudController.prototype,
        ),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { id: 'actor', role, permissions: ['BOOKING_SUPPORT'] },
        }),
      }),
    }) as unknown as ExecutionContext;

  it.each([
    'list',
    'summary',
    'detail',
    'evidenceSource',
    'review',
    'setDetector',
    'scan',
    'markViewed',
    'recipients',
    'notices',
    'requestVerification',
    'actions',
    'linkAction',
    'close',
  ] as const)('rejects a non-Admin from %s', (method) => {
    expect(() => guard.canActivate(contextFor(UserRole.USER, method))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      guard.canActivate(contextFor(UserRole.HOTEL_OWNER, method)),
    ).toThrow(ForbiddenException);
  });

  it('requires the BOOKING_SUPPORT permission even for Admin', () => {
    const context = contextFor(UserRole.ADMIN, 'detail');
    const actor = { id: 'admin', role: UserRole.ADMIN, permissions: [] };
    const guarded = {
      ...context,
      switchToHttp: () => ({ getRequest: () => ({ user: actor }) }),
    } as unknown as ExecutionContext;
    expect(() => guard.canActivate(guarded)).toThrow(ForbiddenException);
  });
});
