import {
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { OwnerForecastQueryDto } from './dto/owner-forecast-query.dto';
import { OwnerForecastService } from './owner-forecast.service';

@ApiTags('Owner Forecast')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.HOTEL_OWNER)
@Controller('owner/forecast')
export class OwnerForecastController {
  constructor(private readonly forecast: OwnerForecastService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Owner-scoped forecast; cached for 15 minutes' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: OwnerForecastQueryDto,
  ) {
    return this.forecast.get(user.id, query);
  }

  @Post('refresh')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Generate a new immutable forecast snapshot' })
  refresh(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: OwnerForecastQueryDto,
  ) {
    return this.forecast.get(user.id, query, true);
  }

  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  history(@CurrentUser() user: AuthenticatedUser) {
    return this.forecast.history(user.id);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  saved(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.forecast.saved(user.id, id);
  }

  @Get(':id/actual')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Compare immutable forecast with actuals after the period',
  })
  actual(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.forecast.actual(user.id, id);
  }
}
