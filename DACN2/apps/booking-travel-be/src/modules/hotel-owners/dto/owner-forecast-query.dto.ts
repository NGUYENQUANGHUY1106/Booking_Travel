import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class OwnerForecastQueryDto {
  @ApiPropertyOptional({
    description: 'Omit to aggregate hotels owned by this account.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  hotelId?: string;

  @ApiPropertyOptional({ description: 'Room ID; requires hotelId.' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  roomId?: string;

  @ApiProperty({ example: '2026-12-01' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateFrom!: string;

  @ApiProperty({ example: '2026-12-14' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateTo!: string;

  @ApiProperty({ enum: ['Asia/Ho_Chi_Minh'] })
  @IsIn(['Asia/Ho_Chi_Minh'])
  timeZone!: 'Asia/Ho_Chi_Minh';
}
