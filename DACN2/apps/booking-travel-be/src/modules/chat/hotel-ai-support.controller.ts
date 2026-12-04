import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsString, MaxLength } from 'class-validator';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { ChatGateway } from './chat.gateway';
import { HotelAiSupportService } from './hotel-ai-support.service';

class UpdateSetupDto {
  @IsBoolean()
  enabled!: boolean;
}

class PreviewDto {
  @IsString()
  @MaxLength(300)
  question!: string;
}

class SendDraftDto {
  @IsString()
  @MaxLength(2000)
  content!: string;
}

@Controller()
@Roles(UserRole.HOTEL_OWNER)
@UseGuards(AccessTokenGuard, RolesGuard)
export class HotelAiSupportController {
  constructor(
    private readonly support: HotelAiSupportService,
    private readonly gateway: ChatGateway,
  ) {}

  @Get('owner/hotels/:hotelId/ai-support')
  setup(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('hotelId') hotelId: string,
  ) {
    return this.support.setup(owner.id, hotelId);
  }

  @Patch('owner/hotels/:hotelId/ai-support')
  update(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('hotelId') hotelId: string,
    @Body() input: UpdateSetupDto,
  ) {
    return this.support.setEnabled(owner.id, hotelId, input.enabled);
  }

  @Post('owner/hotels/:hotelId/ai-support/preview')
  preview(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('hotelId') hotelId: string,
    @Body() input: PreviewDto,
  ) {
    return this.support.preview(owner.id, hotelId, input.question);
  }

  @Get('owner/conversations/:conversationId/ai-drafts')
  drafts(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('conversationId') conversationId: string,
  ) {
    return this.support.ownerDrafts(owner.id, conversationId);
  }

  @Post('owner/ai-drafts/:draftId/send')
  async send(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('draftId') draftId: string,
    @Body() input: SendDraftDto,
  ) {
    const message = await this.support.sendDraft(
      owner.id,
      draftId,
      input.content,
    );
    await this.gateway.broadcastMessage(message.conversationId, message);
    await this.gateway.broadcastAiStatus(message.conversationId);
    return message;
  }

  @Post('owner/ai-drafts/:draftId/retry')
  async retry(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('draftId') draftId: string,
  ) {
    const result = await this.support.retryDraft(owner.id, draftId);
    await this.gateway.broadcastAiStatus(result.conversationId);
    return result;
  }

  @Post('owner/ai-drafts/:draftId/dismiss')
  async dismiss(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('draftId') draftId: string,
  ) {
    const result = await this.support.dismissDraft(owner.id, draftId);
    await this.gateway.broadcastAiStatus(result.conversationId);
    return result;
  }
}
