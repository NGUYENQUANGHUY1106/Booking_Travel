import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { OwnerGuestsController } from './owner-guests.controller';
import { OwnerGuestsService } from './owner-guests.service';
import { ChatMediaService } from './chat-media.service';

@Module({
  imports: [
    AuthorizationModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }]),
  ],
  controllers: [ChatController, OwnerGuestsController],
  providers: [ChatService, ChatGateway, OwnerGuestsService, ChatMediaService],
})
export class ChatModule {}
