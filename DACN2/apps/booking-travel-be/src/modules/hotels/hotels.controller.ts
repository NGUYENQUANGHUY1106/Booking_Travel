import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OwnedResource } from '../../common/decorators/owned-resource.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccessTokenGuard } from '../../common/guards/access-token.guard';
import { OwnershipGuard } from '../../common/guards/ownership.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { HotelComparisonQueryDto } from './dto/hotel-comparison-query.dto';
import { HotelQueryDto } from './dto/hotel-query.dto';
import { HotelStaySearchQueryDto } from './dto/hotel-stay-search-query.dto';
import { HotelMapSearchQueryDto } from './dto/hotel-map-search-query.dto';
import { NearbyHotelSearchQueryDto } from './dto/nearby-hotel-search-query.dto';
import { NearbyPlacesQueryDto } from './dto/nearby-places-query.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { HotelsService } from './hotels.service';
import { HotelModerationService } from './hotel-moderation.service';
import { ReviewHotelSubmissionDto } from './dto/review-hotel-submission.dto';
import { HotelReviewQueryDto } from './dto/hotel-review-query.dto';
import { NearbyPlacesService } from './nearby-places.service';

@ApiTags('Hotels')
@UseGuards(AccessTokenGuard, RolesGuard, OwnershipGuard)
@Controller('hotels')
export class HotelsController {
  constructor(
    private readonly hotels: HotelsService,
    private readonly moderation: HotelModerationService,
    private readonly nearbyPlaces: NearbyPlacesService,
  ) {}

  @Get('review/submissions')
  @Roles(UserRole.ADMIN)
  @Permissions('HOTEL_REVIEW')
  reviewSubmissions(@Query() query: HotelReviewQueryDto) {
    return this.moderation.pending(query);
  }

  @Get('review/submissions/:submissionId')
  @Roles(UserRole.ADMIN)
  @Permissions('HOTEL_REVIEW')
  reviewSubmission(@Param('submissionId') id: string) {
    return this.moderation.detail(id);
  }

  @Post('review/submissions/:submissionId/decision')
  @Roles(UserRole.ADMIN)
  @Permissions('HOTEL_REVIEW')
  reviewDecision(
    @Param('submissionId') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: ReviewHotelSubmissionDto,
  ) {
    return this.moderation.decide(id, user, input);
  }

  @Get()
  @Public()
  list(@Query() query: HotelQueryDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.hotels.list(query, user);
  }

  @Get('search')
  @Public()
  search(@Query() query: HotelStaySearchQueryDto) {
    return this.hotels.search(query);
  }

  @Get('map/search')
  @Public()
  mapSearch(@Query() query: HotelMapSearchQueryDto) {
    return this.hotels.mapSearch(query);
  }

  @Get('nearby')
  @Public()
  nearby(@Query() query: NearbyHotelSearchQueryDto) {
    return this.hotels.nearbySearch(query);
  }

  @Get('compare')
  @Public()
  compare(@Query() query: HotelComparisonQueryDto) {
    return this.hotels.compare(query);
  }

  @Get(':id')
  @Public()
  get(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.hotels.get(id, user);
  }

  @Get(':id/nearby-places')
  @Public()
  nearbyPlacesForHotel(
    @Param('id') id: string,
    @Query() query: NearbyPlacesQueryDto,
  ) {
    return this.nearbyPlaces.list(id, query);
  }

  @Post()
  @Roles(UserRole.HOTEL_OWNER)
  create(
    @Body() input: CreateHotelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotels.create(user, input);
  }

  @Patch(':id')
  @Roles(UserRole.HOTEL_OWNER)
  @OwnedResource({ resource: 'hotel', param: 'id' })
  update(
    @Param('id') id: string,
    @Body() input: UpdateHotelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotels.update(id, user, input);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(UserRole.HOTEL_OWNER)
  @OwnedResource({ resource: 'hotel', param: 'id' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.hotels.remove(id, user);
  }
}
