import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../../auth/auth.module';
import { BookingsModule } from '../../bookings/bookings.module';
import { HotelsModule } from '../../hotels/hotels.module';
import { RoomsModule } from '../../rooms/rooms.module';
import { AiModule } from '../ai.module';
import { TravelLocalProvider } from './local-provider';
import {
  TravelChatController,
  TravelChatThrottle,
} from './travel-chat.controller';
import { TravelChatService } from './travel-chat.service';

@Module({
  imports: [
    AuthModule,
    BookingsModule,
    HotelsModule,
    RoomsModule,
    AiModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 20 }]),
  ],
  controllers: [TravelChatController],
  providers: [TravelChatService, TravelChatThrottle, TravelLocalProvider],
})
export class TravelChatModule {}
