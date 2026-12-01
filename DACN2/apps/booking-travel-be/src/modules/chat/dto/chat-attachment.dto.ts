import {
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { JoinConversationDto } from './join-conversation.dto';

export const CHAT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];
export const CHAT_MAX_BYTES = 10 * 1024 * 1024;

export class ReserveChatAttachmentDto {
  @IsString()
  @Length(1, 120)
  fileName!: string;

  @IsIn(CHAT_MIME_TYPES)
  mimeType!: string;

  @IsInt()
  @Min(12)
  @Max(CHAT_MAX_BYTES)
  sizeBytes!: number;
}

export class SendChatAttachmentDto extends JoinConversationDto {
  @IsIn(['MEDIA', 'LOCATION', 'BOOKING_CARD'])
  kind!: 'MEDIA' | 'LOCATION' | 'BOOKING_CARD';

  @IsOptional()
  @IsString()
  @Length(1, 40)
  id?: string;

  @IsOptional()
  @IsNumber()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @IsLongitude()
  longitude?: number;
}
