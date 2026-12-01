import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { OwnerGuestsController } from './owner-guests.controller';
import { OwnerGuestsService } from './owner-guests.service';
import { AssistantProvider } from '../ai/assistant-provider';
import { HotelAiSupportService } from './hotel-ai-support.service';
import { HotelAiSupportController } from './hotel-ai-support.controller';

@Module({
  imports: [AuthorizationModule],
  controllers: [
    ChatController,
    OwnerGuestsController,
    HotelAiSupportController,
  ],
  providers: [
    ChatService,
    ChatGateway,
    OwnerGuestsService,
    AssistantProvider,
    HotelAiSupportService,
  ],
})
export class ChatModule {}
