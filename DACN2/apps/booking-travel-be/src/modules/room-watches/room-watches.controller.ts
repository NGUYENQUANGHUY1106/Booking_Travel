import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { IsBoolean } from 'class-validator';
import { CurrentUserId } from '../../common/decorators/current-user-id.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  CreatePriceWatchDto,
  RoomWatchesService,
  RoomWatchStayDto,
} from './room-watches.service';

class UpdateRoomWatchDto {
  @IsBoolean()
  paused!: boolean;
}

@Controller('room-watches')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.USER, UserRole.HOTEL_OWNER)
export class RoomWatchesController {
  constructor(private readonly watches: RoomWatchesService) {}

  @Get()
  list(@CurrentUserId() userId: string) {
    return this.watches.list(userId);
  }

  @Post('price')
  price(@CurrentUserId() userId: string, @Body() input: CreatePriceWatchDto) {
    return this.watches.createPrice(userId, input);
  }

  @Post('availability')
  availability(
    @CurrentUserId() userId: string,
    @Body() input: RoomWatchStayDto,
  ) {
    return this.watches.createAvailability(userId, input);
  }

  @Patch(':id')
  update(
    @CurrentUserId() userId: string,
    @Param('id') id: string,
    @Body() input: UpdateRoomWatchDto,
  ) {
    return this.watches.pause(userId, id, input.paused);
  }

  @Delete(':id')
  remove(@CurrentUserId() userId: string, @Param('id') id: string) {
    return this.watches.remove(userId, id);
  }
}
