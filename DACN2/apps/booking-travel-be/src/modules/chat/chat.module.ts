import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { OwnerGuestsController } from './owner-guests.controller';
import { OwnerGuestsService } from './owner-guests.service';
import { ChatMediaService } from './chat-media.service';
import { AssistantProvider } from '../ai/assistant-provider';
import { HotelAiSupportService } from './hotel-ai-support.service';
import { HotelAiSupportController } from './hotel-ai-support.controller';

@Module({
  imports: [
    AuthorizationModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }]),
  ],
  controllers: [
    ChatController,
    OwnerGuestsController,
    HotelAiSupportController,
  ],
  providers: [
    ChatService,
    ChatGateway,
    OwnerGuestsService,
    ChatMediaService,
    AssistantProvider,
    HotelAiSupportService,
  ],
})
export class ChatModule {}
