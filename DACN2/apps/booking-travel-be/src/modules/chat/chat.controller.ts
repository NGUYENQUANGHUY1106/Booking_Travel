import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { ChatService } from './chat.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { ReserveChatAttachmentDto } from './dto/chat-attachment.dto';
import { ChatMediaService } from './chat-media.service';

@ApiTags('Chat')
@UseGuards(AccessTokenGuard, RolesGuard)
@Controller('conversations')
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly media: ChatMediaService,
  ) {}

  @Get()
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.chat.listConversations(user.id, page, limit);
  }

  @Post()
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  create(
    @Body() input: CreateConversationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chat.create(user.id, input);
  }

  @Get(':id')
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.chat.get(id, user);
  }

  @Get(':id/messages')
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  messages(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.chat.listMessages(id, user.id);
  }

  @Patch(':id/read')
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  read(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.chat.markRead(id, user.id);
  }

  @Get(':id/booking-cards')
  @Header('Cache-Control', 'private, no-store')
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  bookingCards(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chat.bookingCards(id, user.id);
  }

  @Post(':id/attachments')
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  reserve(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: ReserveChatAttachmentDto,
  ) {
    return this.media.reserve(id, user.id, input);
  }

  @Post(':id/attachments/:mediaId/finalize')
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  finalize(
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.media.finalize(id, user.id, mediaId);
  }

  @Get(':id/attachments/:mediaId/access')
  @Roles(UserRole.USER, UserRole.HOTEL_OWNER)
  @Header('Cache-Control', 'private, no-store')
  access(
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.media.access(id, user.id, mediaId);
  }
}
