import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AttachmentsModule } from '../attachments/attachments.module';
import { AdvancedFeaturesController } from './advanced-features.controller';
import { AdvancedFeaturesService } from './services/advanced-features.service';
import { OcrEngineService } from './services/ocr-engine.service';
import { OcrDocumentService } from './services/ocr-document.service';

@Module({
  imports: [PrismaModule, AttachmentsModule],
  controllers: [AdvancedFeaturesController],
  providers: [AdvancedFeaturesService, OcrEngineService, OcrDocumentService],
  exports: [AdvancedFeaturesService],
})
export class AdvancedFeaturesModule {}
