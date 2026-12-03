import { PickType } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import { HotelQueryDto } from './hotel-query.dto';

export class HotelComparisonQueryDto extends PickType(HotelQueryDto, [
  'checkIn',
  'checkOut',
  'adults',
  'children',
  'rooms',
] as const) {
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,120}(,[a-zA-Z0-9_-]{1,120}){1,3}$/, {
    message: 'Chọn từ 2 đến 4 khách sạn để so sánh.',
  })
  hotelIds!: string;
}
