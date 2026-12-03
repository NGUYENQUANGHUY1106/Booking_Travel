import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { AdminFraudController } from './admin-fraud.controller';
import { AdminFraudService } from './admin-fraud.service';
import { FraudScanService } from './fraud-scan.service';
import { FraudNoticeService } from './fraud-notice.service';
import { FraudGateway } from './fraud.gateway';

@Module({
  imports: [AuthorizationModule],
  controllers: [AdminFraudController],
  providers: [
    AdminFraudService,
    FraudScanService,
    FraudNoticeService,
    FraudGateway,
  ],
})
export class FraudModule {}
