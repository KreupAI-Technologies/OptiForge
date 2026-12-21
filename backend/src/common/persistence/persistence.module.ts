import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppDocument, AppDocumentCounter } from './app-document.entity';
import { DocumentStore } from './document-store';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AppDocument, AppDocumentCounter])],
  providers: [DocumentStore],
  exports: [DocumentStore],
})
export class PersistenceModule {}
