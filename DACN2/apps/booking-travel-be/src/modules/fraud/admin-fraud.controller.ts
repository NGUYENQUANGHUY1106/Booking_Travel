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
import { Transform, Type } from 'class-transformer';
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
  @IsOptional() @IsString() @MaxLength(1000) cursor?: string;
  @IsOptional()
  @IsIn([
    'priority',
    'severity_asc',
    'severity_desc',
    'newest',
    'oldest',
    'waiting',
  ])
  sort?:
    | 'priority'
    | 'severity_asc'
    | 'severity_desc'
    | 'newest'
    | 'oldest'
    | 'waiting';
  @IsOptional() @IsString() @MaxLength(100) hotelId?: string;
  @IsOptional() @IsString() @MaxLength(100) assigneeId?: string;
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  unread?: boolean;
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  hasNotice?: boolean;
}

class FraudReviewDto {
  @IsIn([
    FraudFlagStatus.REVIEWED,
    FraudFlagStatus.CONFIRMED,
    FraudFlagStatus.FALSE_POSITIVE,
    FraudFlagStatus.INSUFFICIENT_EVIDENCE,
  ])
  status!: FraudFlagStatus;
  @IsString() @MaxLength(500) reason!: string;
  @IsInt() @Min(1) revision!: number;
}

class FraudConfigDto {
  @IsBoolean() enabled!: boolean;
}

class FraudVerificationDto {
  @IsString() recipientId!: string;
  @IsString() @MaxLength(500) purpose!: string;
  @IsInt() @Min(1) revision!: number;
}

class FraudActionDto {
  @IsIn(['HOTEL_RESTRICTION', 'REVIEW_MODERATION'])
  kind!: 'HOTEL_RESTRICTION' | 'REVIEW_MODERATION';
  @IsString() auditId!: string;
  @IsInt() @Min(1) revision!: number;
}

class FraudCloseDto {
  @IsString() @MaxLength(500) reason!: string;
  @IsInt() @Min(1) revision!: number;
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
  list(
    @Query() query: FraudListQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fraud.list(query, actor);
  }

  @Get('metrics')
  metrics() {
    return this.fraud.metrics();
  }

  @Get('summary')
  summary(@CurrentUser() actor: AuthenticatedUser) {
    return this.fraud.summary(actor);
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

  @Get(':id/evidence/:evidenceId')
  evidenceSource(
    @Param('id') id: string,
    @Param('evidenceId') evidenceId: string,
  ) {
    return this.fraud.evidenceSource(id, evidenceId);
  }

  @Post(':id/view')
  markViewed(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.fraud.markViewed(id, actor);
  }

  @Get(':id/notices')
  notices(@Param('id') id: string) {
    return this.fraud.noticeHistory(id);
  }

  @Get(':id/recipients')
  recipients(@Param('id') id: string) {
    return this.fraud.recipientOptions(id);
  }

  @Get(':id/actions')
  actions(@Param('id') id: string) {
    return this.fraud.actionCandidates(id);
  }

  @Post(':id/actions')
  linkAction(
    @Param('id') id: string,
    @Body() input: FraudActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fraud.linkAction(id, input, actor);
  }

  @Post(':id/close')
  close(
    @Param('id') id: string,
    @Body() input: FraudCloseDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fraud.close(id, input, actor);
  }

  @Post(':id/verification-preview')
  verificationPreview(
    @Param('id') id: string,
    @Body() input: FraudVerificationDto,
  ) {
    return this.fraud.previewVerification(id, input.recipientId, input.purpose);
  }

  @Post(':id/verification-request')
  requestVerification(
    @Param('id') id: string,
    @Body() input: FraudVerificationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fraud.requestVerification(id, input, actor);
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
