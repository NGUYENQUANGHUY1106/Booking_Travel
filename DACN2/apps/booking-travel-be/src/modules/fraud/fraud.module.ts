import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { AdminFraudController } from './admin-fraud.controller';
import { AdminFraudService } from './admin-fraud.service';
import { FraudScanService } from './fraud-scan.service';

@Module({
  imports: [AuthorizationModule],
  controllers: [AdminFraudController],
  providers: [AdminFraudService, FraudScanService],
})
export class FraudModule {}
