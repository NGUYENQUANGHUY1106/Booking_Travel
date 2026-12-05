import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { IsIn } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { DisplayRateService } from './display-rate.service';

const DISPLAY_FIELDS = {
  displayLanguage: true,
  displayCurrency: true,
} as const;

class DisplayPreferencesInput {
  @IsIn(['vi', 'en'])
  displayLanguage!: 'vi' | 'en';

  @IsIn(['VND', 'USD'])
  displayCurrency!: 'VND' | 'USD';
}

@Controller('users')
export class DisplayPreferencesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: DisplayRateService,
  ) {}

  @Get('me/display-preferences')
  @UseGuards(AccessTokenGuard)
  @Header('Cache-Control', 'private, no-store')
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: DISPLAY_FIELDS,
    });
  }

  @Patch('me/display-preferences')
  @UseGuards(AccessTokenGuard)
  @Header('Cache-Control', 'private, no-store')
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: DisplayPreferencesInput,
  ) {
    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        displayLanguage: input.displayLanguage,
        displayCurrency: input.displayCurrency,
      },
      select: DISPLAY_FIELDS,
    });
  }

  @Get('display-rate')
  @Header('Cache-Control', 'no-store')
  async rate() {
    return { rate: await this.rates.get() };
  }
}
