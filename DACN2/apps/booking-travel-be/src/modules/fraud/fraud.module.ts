import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { AdminFraudController } from './admin-fraud.controller';
import { AdminFraudService } from './admin-fraud.service';
import { FraudScanService } from './fraud-scan.service';
import { FraudNoticeService } from './fraud-notice.service';

@Module({
  imports: [AuthorizationModule],
  controllers: [AdminFraudController],
  providers: [AdminFraudService, FraudScanService, FraudNoticeService],
})
export class FraudModule {}
