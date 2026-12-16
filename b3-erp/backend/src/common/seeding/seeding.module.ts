import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { CompanyProvisioningService } from './company-provisioning.service';

@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [CompanyProvisioningService],
  exports: [CompanyProvisioningService],
})
export class SeedingModule {}
