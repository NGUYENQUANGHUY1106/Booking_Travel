import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import configuration from './config/configuration';
import { validateProductionEnvironment } from './config/production-environment';
import { DatabaseModule } from './infrastructure/database/database.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { AdminModule } from './modules/admin/admin.module';
import { AddressesModule } from './modules/addresses/addresses.module';
import { AiModule } from './modules/ai/ai.module';
import { TravelChatModule } from './modules/ai/travel-chat/travel-chat.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuthModule } from './modules/auth/auth.module';
import { AvailabilityModule } from './modules/availability/availability.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { ChatModule } from './modules/chat/chat.module';
import { FavoritesModule } from './modules/favorites/favorites.module';
import { FraudModule } from './modules/fraud/fraud.module';
import { HotelOwnersModule } from './modules/hotel-owners/hotel-owners.module';
import { MediaModule } from './modules/media/media.module';
import { HotelsModule } from './modules/hotels/hotels.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { PromotionsModule } from './modules/promotions/promotions.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { RoomWatchesModule } from './modules/room-watches/room-watches.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { TravelModule } from './modules/travel/travel.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      ignoreEnvFile:
        process.env.NODE_ENV === 'production' ||
        process.env.BOOKING_AI_DEMO === '1',
      envFilePath: ['.env', '../../.env'],
      validate: validateProductionEnvironment,
      load: [configuration],
    }),
    DatabaseModule,
    QueueModule,
    StorageModule,
    AuthModule,
    UsersModule,
    HotelOwnersModule,
    MediaModule,
    HotelsModule,
    RoomsModule,
    AvailabilityModule,
    PricingModule,
    BookingsModule,
    PaymentsModule,
    FavoritesModule,
    FraudModule,
    ReviewsModule,
    ChatModule,
    NotificationsModule,
    RoomWatchesModule,
    PromotionsModule,
    ReportsModule,
    AnalyticsModule,
    AdminModule,
    AddressesModule,
    AiModule,
    TravelChatModule,
    TravelModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
