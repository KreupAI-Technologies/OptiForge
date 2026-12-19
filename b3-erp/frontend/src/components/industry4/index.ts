// Industry 4.0 Smart Manufacturing Components
export { LiveOEEDashboard } from './LiveOEEDashboard';
export type { OEEData, OEEGaugeProps, LiveOEEDashboardProps } from './LiveOEEDashboard';

export { MachineStatusGrid } from './MachineStatusGrid';
export type { Machine, MachineStatus, MachineStatusGridProps } from './MachineStatusGrid';

export { IoTSensorCharts } from './IoTSensorCharts';
export type { SensorData, SensorReading, IoTSensorChartsProps } from './IoTSensorCharts';

export { ProductionLineFlow } from './ProductionLineFlow';
export type { Station, StationStatus, WorkItem, ProductionLineFlowProps } from './ProductionLineFlow';

export { RealTimeAlertsBanner } from './RealTimeAlertsBanner';
export type { ProductionAlert, AlertSeverity, AlertType, RealTimeAlertsBannerProps } from './RealTimeAlertsBanner';

// Digital Twin Components
export { FactoryFloor3D } from './FactoryFloor3D';
export type { FloorMachine, FloorZone, FactoryFloor3DProps } from './FactoryFloor3D';

export { EquipmentHealthCards } from './EquipmentHealthCards';
export type { Equipment, HealthStatus as EquipmentHealthStatus, HealthMetric, MaintenancePrediction, EquipmentHealthCardsProps } from './EquipmentHealthCards';

export { ProductionSimulation } from './ProductionSimulation';
export type { SimulationScenario, SimulationParameters, SimulationResults, ProductionSimulationProps } from './ProductionSimulation';

export { AssetTrackingMap } from './AssetTrackingMap';
export type { TrackedAsset, AssetType, TrackingMethod, AssetStatus, AssetTrackingMapProps } from './AssetTrackingMap';

// Smart Analytics & AI Components
export { AIInsightsPanel } from './AIInsightsPanel';
export type { MLPrediction, InsightCategory, InsightPriority, AIInsightsPanelProps } from './AIInsightsPanel';

export { AnomalyDetection } from './AnomalyDetection';
export type { Anomaly, AnomalyType, AnomalySeverity, MetricType, AnomalyDetectionProps } from './AnomalyDetection';

export { PredictiveQualityCharts } from './PredictiveQualityCharts';
export type { QualityDataPoint, QualityMetric, PredictiveQualityChartsProps } from './PredictiveQualityCharts';

export { SmartRecommendations } from './SmartRecommendations';
export type { Recommendation, RecommendationType, RecommendationImpact, SmartRecommendationsProps } from './SmartRecommendations';

export { NaturalLanguageQuery } from './NaturalLanguageQuery';
export type { QueryResult, SuggestedQuery, NaturalLanguageQueryProps } from './NaturalLanguageQuery';

// Connected Supply Chain Components
export { SupplyChainMap } from './SupplyChainMap';
export type { Shipment, SupplyNode, GeoLocation, ShipmentStatus, TransportMode, LocationType, SupplyChainMapProps } from './SupplyChainMap';

export { VendorRiskHeatmap } from './VendorRiskHeatmap';
export type { Vendor, RiskScore, RiskLevel as VendorRiskLevel, RiskCategory, VendorTier, VendorRiskHeatmapProps } from './VendorRiskHeatmap';

export { LeadTimeTimeline } from './LeadTimeTimeline';
export type { Order, Milestone as LeadTimeMilestone, OrderStatus, MilestoneStatus as LeadTimeMilestoneStatus, LeadTimeStats, LeadTimeTimelineProps } from './LeadTimeTimeline';

export { InventoryOptimization } from './InventoryOptimization';
export type { ReorderSuggestion, DemandForecast as InventoryDemandForecast, CostImpact, ReorderUrgency, InventoryStatus, AIConfidence, InventoryMetrics, InventoryOptimizationProps } from './InventoryOptimization';

// Automation & Integration Components
export { MESIntegrationDashboard } from './MESIntegrationDashboard';
export type { DataEntity, SyncEvent, SyncMetrics, MESConnection, SyncStatus, DataFlow, EntityType, MESIntegrationDashboardProps } from './MESIntegrationDashboard';

export { AutomatedWorkflowStatus } from './AutomatedWorkflowStatus';
export type { AutomatedWorkflow, WorkflowExecution, WorkflowStep, WorkflowStatus, TriggerType, StepStatus, AutomatedWorkflowStatusProps } from './AutomatedWorkflowStatus';

export { IntegrationHealthMonitor } from './IntegrationHealthMonitor';
export type { ConnectedSystem, HealthCheck, SystemMetric, HealthEvent, HealthStatus as IntegrationHealthStatus, SystemType, IntegrationHealthMonitorProps } from './IntegrationHealthMonitor';

export { BarcodeScanner } from './BarcodeScanner';
export type { ScannedItem, ScanHistory, WIPStatus, ScanMode, ScanResult, BarcodeScannerProps } from './BarcodeScanner';

// Industry 5.0 Human-Centric Design Components
export { PersonalizedDashboard } from './PersonalizedDashboard';
export type { DashboardWidget, WidgetSize, WidgetCategory, UserRole as DashboardUserRole, PersonalizedDashboardProps } from './PersonalizedDashboard';

export { RoleBasedViews } from './RoleBasedViews';
export type { UserRole, RoleConfig, QuickAction, DashboardSection, RoleBasedViewsProps } from './RoleBasedViews';

export { OperatorWorkstation } from './OperatorWorkstation';
export type { WorkstationMode, JobStatus, CurrentJob, WorkstationAction, QualityCheck, OperatorWorkstationProps } from './OperatorWorkstation';

export { SkillMatrixVisualization } from './SkillMatrixVisualization';
export type { SkillLevel, SkillCategory, Skill, Employee, EmployeeSkill, Certification, SkillGap, SkillMatrixVisualizationProps } from './SkillMatrixVisualization';

export { WorkloadBalanceCharts } from './WorkloadBalanceCharts';
export type { WorkloadStatus, TimeframeType, TeamMember, WorkloadTask, TeamWorkload, WorkloadBalanceChartsProps } from './WorkloadBalanceCharts';

export { ErgonomicAlerts } from './ErgonomicAlerts';
export type { AlertType as ErgonomicAlertType, AlertPriority, ErgonomicAlert, BreakSchedule, WellnessMetrics, IoTSensorStatus, ErgonomicAlertsProps } from './ErgonomicAlerts';

// Industry 5.0 Sustainability Dashboard Components
export { CarbonFootprintTracker } from './CarbonFootprintTracker';
export type { CarbonFootprintTrackerProps } from './CarbonFootprintTracker';

export { EnergyConsumptionDashboard } from './EnergyConsumptionDashboard';
export type { EnergyConsumptionDashboardProps } from './EnergyConsumptionDashboard';

export { WasteReductionMetrics } from './WasteReductionMetrics';
export type { WasteReductionMetricsProps } from './WasteReductionMetrics';

export { WaterUsageMonitor } from './WaterUsageMonitor';
export type { WaterUsageMonitorProps } from './WaterUsageMonitor';

export { SustainabilityScorecard } from './SustainabilityScorecard';
export type { KPICategory, KPIStatus, Period, SustainabilityKPI, ESGScore, PeriodData, SustainabilityScorecardProps } from './SustainabilityScorecard';

export { GreenSupplierBadges } from './GreenSupplierBadges';
export type { GreenSupplierBadgesProps } from './GreenSupplierBadges';

// Industry 5.0 Resilience & Flexibility Components
export { default as SupplyChainRiskDashboard } from './SupplyChainRiskDashboard';
export type { RiskLevel as SupplyChainRiskLevel, SourceType, StockStatus, SupplierRisk, BufferStock, RiskAlert } from './SupplyChainRiskDashboard';

export { default as ScenarioPlanningTool } from './ScenarioPlanningTool';
export type { DisruptionType, ImpactSeverity, ScenarioStatus, ScenarioParameter, ImpactResult, MitigationAction, Scenario } from './ScenarioPlanningTool';

export { default as CapacityFlexibilityView } from './CapacityFlexibilityView';
export type { CapacityStatus, SurgeLevel, ResourceType, CapacityResource, DemandForecast as CapacityDemandForecast, SurgeIndicator, FlexibilityOption } from './CapacityFlexibilityView';

export { default as BusinessContinuityStatus } from './BusinessContinuityStatus';
export type { HealthStatus as ContinuityHealthStatus, ProcessCategory, RecoveryPriority, CriticalProcess, IncidentHistory, RecoveryPlan, ContinuityMetric } from './BusinessContinuityStatus';

// Industry 5.0 Collaborative Manufacturing Components
export { default as RealTimeCollaborationPanel } from './RealTimeCollaborationPanel';
export type { UserStatus, ActivityType, ResourceType as CollabResourceType, ActiveUser, ResourceActivity, RecentActivity } from './RealTimeCollaborationPanel';

export { default as TeamChatIntegration } from './TeamChatIntegration';
export type { ChannelType, MessageType, MessageStatus, ChatChannel, ChatParticipant, ChatMessage, MessageAttachment, MessageReaction } from './TeamChatIntegration';

export { default as HandoffChecklists } from './HandoffChecklists';
export type { ShiftType, HandoffStatus, ItemPriority, ItemCategory, ChecklistItem, ActiveIssue, ProductionStatus, ShiftHandoff } from './HandoffChecklists';

export { default as CrossFunctionalTimeline } from './CrossFunctionalTimeline';
export type { MilestoneType, MilestoneStatus as ProjectMilestoneStatus, Milestone as ProjectMilestone, Project } from './CrossFunctionalTimeline';

export { default as CustomerPortal } from './CustomerPortal';
export type { ApprovalStatus, ProjectPhase, CustomerMilestone, CustomerDocument, CustomerOrder, CustomerUpdate, CustomerContact } from './CustomerPortal';
