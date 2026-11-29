import {
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsString, Length } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PriceInsightService } from './price-insight.service';

class PriceInsightInput {
  @IsString()
  @Length(3, 4100)
  quoteId!: string;
}

@ApiTags('AI')
@Controller('ai/price-insight')
@UseGuards(AccessTokenGuard, ThrottlerGuard)
export class PriceInsightController {
  constructor(private readonly insights: PriceInsightService) {}

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  get(
    @Body() input: PriceInsightInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.insights.get(input.quoteId, user);
  }
}
