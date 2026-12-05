import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { HotelsModule } from '../hotels/hotels.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RoomsModule } from '../rooms/rooms.module';
import { RoomWatchesController } from './room-watches.controller';
import { RoomWatchesService } from './room-watches.service';

@Module({
  imports: [
    AuthorizationModule,
    HotelsModule,
    RoomsModule,
    NotificationsModule,
  ],
  controllers: [RoomWatchesController],
  providers: [RoomWatchesService],
})
export class RoomWatchesModule {}
