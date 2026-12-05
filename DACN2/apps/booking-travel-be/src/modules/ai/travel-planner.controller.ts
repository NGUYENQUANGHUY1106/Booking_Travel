import {
  Body,
  Controller,
  Header,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import {
  PLANNER_INTERESTS,
  TravelPlannerService,
  type PlannerInterest,
} from './travel-planner.service';

class TravelPlannerInput {
  @IsOptional()
  @IsIn(PLANNER_INTERESTS)
  interest?: PlannerInterest;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  budgetVnd?: number;
}

@Controller('ai/travel-planner')
@UseGuards(AccessTokenGuard, RolesGuard, ThrottlerGuard)
@Roles(UserRole.USER, UserRole.HOTEL_OWNER)
export class TravelPlannerController {
  constructor(private readonly planner: TravelPlannerService) {}

  @Post(':bookingId')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: TravelPlannerInput,
  ) {
    return this.planner.create(bookingId, user.id, input);
  }
}
