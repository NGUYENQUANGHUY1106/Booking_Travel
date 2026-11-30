import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import {
  OwnerPricingController,
  PublicPricingController,
  OwnerPricingSuggestionController,
} from './pricing.controller';
import { PricingService } from './pricing.service';
import { PricingSuggestionService } from './pricing-suggestion.service';

@Module({
  imports: [AuthModule],
  controllers: [
    OwnerPricingController,
    PublicPricingController,
    OwnerPricingSuggestionController,
  ],
  providers: [PricingService, PricingSuggestionService],
  exports: [PricingService],
})
export class PricingModule {}
