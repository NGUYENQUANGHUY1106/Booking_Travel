import {
  IsArray,
  IsString,
  Matches,
  MaxLength,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ConfirmedSuggestionNightDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @Matches(/^\d{1,12}$/) price!: string;
}

export class GeneratePricingSuggestionDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) endDateExclusive!: string;
}

export class ApplyPricingSuggestionDto {
  @IsString() @MaxLength(100) requestId!: string;
  @IsArray()
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => ConfirmedSuggestionNightDto)
  nights!: ConfirmedSuggestionNightDto[];
}
