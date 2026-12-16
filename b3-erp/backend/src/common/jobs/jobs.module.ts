import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobOutboxEntry } from './job-outbox.entity';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';

/** Safe queueing, job outbox, monitoring and admin for all Bull queues (GAP-13). */
@Global()
@Module({
  imports: [DiscoveryModule, TypeOrmModule.forFeature([JobOutboxEntry])],
  controllers: [JobsController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
