import { forwardRef, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module';
import { BookingsModule } from '../bookings/bookings.module';
import { HotelsModule } from '../hotels/hotels.module';
import { AssistantProvider } from './assistant-provider';
import { AssistantRetrievalService } from './assistant-retrieval.service';
import { AssistantService } from './assistant.service';
import { AiController } from './ai.controller';
import { HotelRecommendationsController } from './hotel-recommendations.controller';
import { HotelRecommendationsService } from './hotel-recommendations.service';
import { EmbeddingProvider } from './embedding-provider';
import { HotelEmbeddingQueueService } from './hotel-embedding-queue.service';
import { HotelEmbeddingService } from './hotel-embedding.service';
import { SmartSearchService } from './smart-search.service';
import { ReviewSummaryService } from './review-summary.service';
import { ReviewSummaryProvider } from './review-summary.provider';
import { PriceInsightController } from './price-insight.controller';
import { HotelComparisonInsightService } from './hotel-comparison-insight.service';
import { TravelPlannerController } from './travel-planner.controller';
import { TravelPlannerService } from './travel-planner.service';
import { PriceInsightService } from './price-insight.service';

@Module({
  imports: [
    forwardRef(() => HotelsModule),
    AuthModule,
    BookingsModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 20 }]),
  ],
  controllers: [
    AiController,
    HotelRecommendationsController,
    PriceInsightController,
    TravelPlannerController,
  ],
  providers: [
    SmartSearchService,
    ReviewSummaryService,
    ReviewSummaryProvider,
    AssistantService,
    AssistantProvider,
    AssistantRetrievalService,
    EmbeddingProvider,
    HotelEmbeddingService,
    HotelEmbeddingQueueService,
    HotelRecommendationsService,
    PriceInsightService,
    TravelPlannerService,
    HotelComparisonInsightService,
  ],
  exports: [HotelEmbeddingService, HotelEmbeddingQueueService],
})
export class AiModule {}
