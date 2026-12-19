import { Controller, Get } from '@nestjs/common';
import { ProcurementInsightsService } from '../services/procurement-insights.service';

// Read-only dashboard endpoints for the procurement feature pages.
@Controller('procurement/insights')
export class ProcurementInsightsController {
  constructor(private readonly service: ProcurementInsightsService) {}

  @Get('analytics')
  analytics() {
    return this.service.getAnalytics();
  }

  @Get('automation')
  automation() {
    return this.service.getAutomation();
  }

  @Get('compliance')
  compliance() {
    return this.service.getCompliance();
  }

  @Get('risk')
  risk() {
    return this.service.getRisk();
  }

  @Get('diversity')
  diversity() {
    return this.service.getDiversity();
  }

  @Get('quality-assurance')
  qualityAssurance() {
    return this.service.getQualityAssurance();
  }

  @Get('strategic-sourcing')
  strategicSourcing() {
    return this.service.getStrategicSourcing();
  }

  @Get('marketplace')
  marketplace() {
    return this.service.getMarketplace();
  }

  @Get('budget')
  budget() {
    return this.service.getBudget();
  }

  @Get('savings')
  savings() {
    return this.service.getSavings();
  }

  @Get('relationships')
  relationships() {
    return this.service.getRelationshipInsights();
  }

  @Get('collaboration')
  collaboration() {
    return this.service.getCollaboration();
  }

  @Get('onboarding')
  onboarding() {
    return this.service.getOnboarding();
  }

  /** Vendor-management dashboard: summary, per-vendor operations, risks, pending actions, activity. */
  @Get('vendor-management')
  vendorManagement() {
    return this.service.getVendorManagement();
  }

  @Get('compliance-violations')
  complianceViolations() {
    return this.service.getComplianceViolations();
  }
}
