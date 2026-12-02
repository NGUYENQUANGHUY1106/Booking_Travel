import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  FraudFlagStatus,
  FraudSeverity,
  FraudTargetType,
  UserRole,
} from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { AdminFraudService } from './admin-fraud.service';
import { FraudScanService } from './fraud-scan.service';

class FraudListQueryDto {
  @IsOptional() @IsEnum(FraudFlagStatus) status?: FraudFlagStatus;
  @IsOptional() @IsEnum(FraudSeverity) severity?: FraudSeverity;
  @IsOptional() @IsEnum(FraudTargetType) targetType?: FraudTargetType;
  @IsOptional() @IsString() @MaxLength(64) detectorId?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

class FraudReviewDto {
  @IsIn([
    FraudFlagStatus.REVIEWED,
    FraudFlagStatus.CONFIRMED,
    FraudFlagStatus.FALSE_POSITIVE,
  ])
  status!: FraudFlagStatus;
  @IsString() @MaxLength(500) reason!: string;
  @IsInt() @Min(1) revision!: number;
}

class FraudConfigDto {
  @IsBoolean() enabled!: boolean;
}

@ApiTags('Admin fraud flags')
@ApiBearerAuth()
@Controller('admin/fraud-flags')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Permissions('BOOKING_SUPPORT')
export class AdminFraudController {
  constructor(
    private readonly fraud: AdminFraudService,
    private readonly scanner: FraudScanService,
  ) {}

  @Get()
  list(@Query() query: FraudListQueryDto) {
    return this.fraud.list(query);
  }

  @Get('metrics')
  metrics() {
    return this.fraud.metrics();
  }

  @Get('detectors')
  detectors() {
    return this.fraud.configs();
  }

  @Patch('detectors/:id')
  setDetector(
    @Param('id') id: string,
    @Body() input: FraudConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fraud.setConfig(id, input.enabled, actor);
  }

  @Post('scan')
  scan() {
    return this.scanner.run();
  }

  @Get(':id')
  detail(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.fraud.detail(id, actor);
  }

  @Patch(':id/review')
  review(
    @Param('id') id: string,
    @Body() input: FraudReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fraud.review(id, input, actor);
  }
}
