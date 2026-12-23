import { Controller, Get, Post, Patch, Body, Param, Query } from '@nestjs/common';
import { ProcurementService } from '../services/procurement.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { GRN } from '../entities/grn.entity';
import { GenerateProjectPrDto } from '../dto/project-pr.dto';
import { actorOr } from '../../../common/tenancy/tenant-context';

@Controller('api/procurement')
export class ProcurementController {
  constructor(private readonly service: ProcurementService) {}

  @Post('reserve/:projectId/:bomHeaderId')
  reserveStock(@Param('projectId') projectId: string, @Param('bomHeaderId') bomHeaderId: string) {
    return this.service.reserveBOMItems(projectId, bomHeaderId);
  }

  @Get('boms/:projectId')
  projectBoms(@Param('projectId') projectId: string) {
    return this.service.projectBoms(projectId);
  }

  @Get('stock-check/:projectId')
  stockCheck(@Param('projectId') projectId: string, @Query('bomHeaderId') bomHeaderId?: string) {
    return this.service.stockCheck(projectId, bomHeaderId || undefined);
  }

  @Post('pr')
  createPR(@Body() dto: GenerateProjectPrDto) {
    return this.service.generatePRFromBOM(
      dto.projectId,
      dto.bomHeaderId,
      dto.lines,
      dto.requiredByDate,
      { priority: dto.priority, justification: dto.justification },
    );
  }

  @Get('pr/:projectId')
  getPRs(@Param('projectId') projectId: string) {
    return this.service.getPRs(projectId);
  }

  @Get('grn-items/:projectId')
  getGRNItems(@Param('projectId') projectId: string) {
    return this.service.getGRNItems(projectId);
  }

  /**
   * The shortfall plus whether the project has a released BOM at all, so a
   * caller can tell "stock covers everything" (hasBom, no items) from "no
   * BOM to compute from".
   */
  @Get('pr-shortfall-items/:projectId/summary')
  async getPRShortfallSummary(@Param('projectId') projectId: string) {
    const [hasBom, items] = await Promise.all([
      this.service.hasBomHeader(projectId),
      this.service.getPRShortfallItems(projectId),
    ]);
    return { hasBom, items };
  }

  @Get('pr-shortfall-items/:projectId')
  getPRShortfallItems(@Param('projectId') projectId: string) {
    return this.service.getPRShortfallItems(projectId);
  }

  @Post('grn')
  createGRN(
    @Body(new EntityBodyPipe(GRN))
    data: {
      purchaseOrderId: string;
      receivedBy: string;
      deliveryNoteRef: string;
      receivedDate?: string;
      lines?: GRN['lines'];
    },
  ) {
    return this.service.createGRN(
      data.purchaseOrderId,
      actorOr(data.receivedBy),
      data.deliveryNoteRef,
      { receivedDate: data.receivedDate || null, lines: data.lines ?? null },
    );
  }

  @Patch('grn/:id/qc')
  updateQC(@Param('id') id: string, @Body() data: { passed: boolean; notes: string }) {
    return this.service.updateQCStatus(id, data.passed, data.notes);
  }
}
