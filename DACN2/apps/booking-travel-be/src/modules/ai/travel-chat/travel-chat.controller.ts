import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Injectable,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { AccessTokenGuard } from '../../../common/guards/access-token.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user';
import { TravelChatService } from './travel-chat.service';

class TravelChatStay {
  @IsString() @Length(1, 80) @Matches(/\S/) destination!: string;
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  checkIn!: string;
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  checkOut!: string;
  @IsInt() @Min(1) @Max(40) adults!: number;
  @IsInt() @Min(1) @Max(10) rooms!: number;
}

export class TravelChatMessage {
  @IsString() @Length(1, 720) message!: string;
  @IsUUID() clientMessageId!: string;
  @IsOptional() @IsString() @Length(1, 80) conversationId?: string;
  @IsOptional() @IsUUID() guestToken?: string;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TravelChatStay)
  stay?: TravelChatStay;
}

export class TravelChatQuote {
  @IsString() @Length(1, 80) conversationId!: string;
  @IsUUID() resultId!: string;
  @IsInt() @Min(1) @Max(1000) revision!: number;
}

@Injectable()
export class TravelChatThrottle extends ThrottlerGuard {
  protected override getTracker(request: {
    user?: AuthenticatedUser;
    ip: string;
  }): Promise<string> {
    return Promise.resolve(
      request.user ? 'account:' + request.user.id : 'guest:' + request.ip,
    );
  }
}

@Controller('ai/travel-chat')
@UseGuards(AccessTokenGuard, TravelChatThrottle)
export class TravelChatController {
  constructor(private readonly chat: TravelChatService) {}

  @Post('messages')
  @HttpCode(200)
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  message(
    @Body() input: TravelChatMessage,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.chat.message(input, user);
  }

  @Post('quote')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  quote(
    @Body() input: TravelChatQuote,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chat.quote(input, user);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  clear(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.chat.clear(id, user);
  }
}
