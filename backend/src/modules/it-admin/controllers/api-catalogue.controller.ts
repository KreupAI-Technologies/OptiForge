import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiCatalogueService } from '../services/api-catalogue.service';

@ApiTags('IT Admin - API Catalogue')
@Controller('it-admin/api-catalogue')
export class ApiCatalogueController {
  constructor(private readonly service: ApiCatalogueService) {}

  @Get()
  @ApiOperation({
    summary:
      'Every route this server serves, the access each needs, and its request figures on this instance',
  })
  catalogue() {
    return this.service.catalogue();
  }
}
