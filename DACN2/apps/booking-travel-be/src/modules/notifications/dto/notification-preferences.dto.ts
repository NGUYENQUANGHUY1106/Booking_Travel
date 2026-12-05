import { IsBoolean, ValidateIf } from 'class-validator';

export class NotificationPreferencesDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  dealsInApp?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  dealsPush?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  roomAlertsInApp?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  roomAlertsPush?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  chatInApp?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  chatPush?: boolean;
}
