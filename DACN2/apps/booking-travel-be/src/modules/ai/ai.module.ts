import { forwardRef, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module';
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

@Module({
  imports: [
    forwardRef(() => HotelsModule),
    AuthModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 20 }]),
  ],
  controllers: [AiController, HotelRecommendationsController],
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
  ],
  exports: [HotelEmbeddingService, HotelEmbeddingQueueService],
})
export class AiModule {}
