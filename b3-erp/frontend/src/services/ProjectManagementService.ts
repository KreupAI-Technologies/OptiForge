import { apiClient } from './api/client';

// NestJS domain backend base URL (port 3001). The new project-management
// feature endpoints (settings/templates/milestone-templates/analytics) live here.
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

/**
 * fetch wrapper that always sends the HttpOnly JWT cookie so requests reach the
 * JWT-guarded NestJS API. Cross-origin (3000→3001) needs `credentials: 'include'`;
 * the cookie is SameSite=Lax so it is only ever sent same-site.
 */
function fetchWithAuth(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    return fetch(input, { credentials: 'include', ...init });
}

export interface PmProjectPlan {
    id: string;
    companyId?: string;
    projectCode?: string;
    projectName: string;
    client?: string;
    projectManager?: string;
    startDate?: string;
    endDate?: string;
    estimatedBudget?: number;
    actualBudget?: number;
    status?: string;
    priority?: string;
    progressPercentage?: number;
    phase?: string;
    milestones?: number;
    completedMilestones?: number;
    teamSize?: number;
    location?: string;
    projectType?: string;
    riskLevel?: string;
    plannedHours?: number;
    actualHours?: number;
}

export interface PmCommissioningRecord {
    id: string;
    companyId?: string;
    projectCode?: string;
    projectName?: string;
    siteLocation?: string;
    commissioningDate?: string;
    commissioningEngineer?: string;
    status?: string;
    testsPassed?: number;
    totalTests?: number;
    equipmentCount?: number;
    commissionedEquipment?: number;
    issuesFound?: number;
    resolvedIssues?: number;
    clientRepresentative?: string;
    documentStatus?: string;
    handoverDate?: string;
    [key: string]: any;
}

export interface PmSettings {
    id?: string;
    companyId?: string;
    defaultCurrency: string;
    fiscalYearStart: string;
    defaultProjectPrefix: string;
    autoNumbering: boolean;
    documentRetention: string;
    projectApprovalRequired: boolean;
    milestoneApprovalRequired: boolean;
    documentApprovalRequired: boolean;
    budgetApprovalThreshold: string;
    changeOrderApprovalLevels: string;
    projectStartNotification: boolean;
    milestoneCompleteNotification: boolean;
    budgetExceededNotification: boolean;
    scheduleDelayNotification: boolean;
    emailNotifications: boolean;
    smsNotifications: boolean;
    projectManagerApproval: boolean;
    departmentHeadApproval: boolean;
    financeApproval: boolean;
    ceoApprovalThreshold: string;
}

export interface PmTemplate {
    id: string;
    templateName: string;
    projectType: string;
    description: string;
    category: string;
    complexity: string;
    estimatedDuration: string;
    estimatedBudget: string;
    phases: any[];
    milestones: number;
    tasks: number;
    resources: string[];
    deliverables: string[];
    defaultSettings: any;
    tags: string[];
    usageCount: number;
    lastUsed: string;
    createdBy: string;
    createdDate?: string;
    isActive: boolean;
    isFavorite: boolean;
}

export interface PmMilestoneTemplate {
    id: string;
    templateName: string;
    projectType: string;
    description: string;
    totalMilestones: number;
    estimatedDuration: string;
    milestones: any[];
    usageCount: number;
    lastUsed: string;
    createdBy: string;
    createdDate?: string;
    isActive: boolean;
}

export interface PmChangeOrder {
    id: string;
    companyId?: string;
    changeOrderNumber: string;
    projectId: string;
    projectName: string;
    requestDate: string;
    requestedBy: string;
    requestedByRole: string;
    changeType: string;
    priority: string;
    title: string;
    description: string;
    reason: string;
    impactOnCost: number;
    impactOnSchedule: number;
    originalBudget: number;
    revisedBudget: number;
    originalEndDate: string;
    revisedEndDate: string;
    status: string;
    approvedBy: string;
    approvalDate: string;
    implementationDate: string;
    completionDate: string;
    attachments: number;
    remarks: string;
}

export interface PmDeliverable {
    id: string;
    companyId?: string;
    deliverableNumber: string;
    deliverableName: string;
    projectNumber: string;
    projectName: string;
    type: string;
    description: string;
    assignedTo: string;
    plannedDate: string;
    actualDate?: string;
    status: string;
    progress: number;
    dependencies: string[];
    quantity: number;
    unit: string;
    notes: string;
}

export interface PmProjectIssue {
    id: string;
    companyId?: string;
    number: string;
    title: string;
    type: string;
    category: string;
    projectNumber: string;
    projectName: string;
    description: string;
    impact: string;
    probability: string;
    status: string;
    priority: string;
    raisedBy: string;
    assignedTo: string;
    raisedDate: string;
    targetDate: string;
    resolvedDate?: string;
    mitigationPlan: string;
    costImpact: number;
    scheduleImpact: number;
}

export interface PmAnalyticsSummary {
    metrics: {
        totalProjects: number;
        activeProjects: number;
        completedProjects: number;
        delayedProjects: number;
        totalRevenue: number;
        totalCost: number;
        profitMargin: number;
        onTimeDelivery: number;
    };
    projectTypeMetrics: Array<{
        type: string;
        count: number;
        revenue: number;
        cost: number;
        avgDuration: number;
        successRate: number;
        color: string;
    }>;
    topProjects: Array<{
        name: string;
        revenue: number;
        profit: number;
        margin: number;
        status: string;
    }>;
}

// --- Newly-wired PM CRUD list feature types ---
export interface PmSiteIssue {
    id: string;
    companyId?: string;
    issueNumber?: string;
    projectId?: string;
    projectName?: string;
    issueTitle?: string;
    issueType?: string;
    severity?: string;
    priority?: string;
    reportedDate?: string;
    reportedBy?: string;
    reportedByRole?: string;
    location?: string;
    description?: string;
    impactOnWork?: string;
    rootCause?: string;
    proposedSolution?: string;
    assignedTo?: string;
    targetDate?: string;
    actualResolutionDate?: string;
    status?: string;
    resolutionDetails?: string;
    costImpact?: number;
    scheduleImpact?: number;
    preventiveMeasures?: string;
    attachments?: number;
    relatedIssues?: string[];
}

export interface PmMaterialConsumption {
    id: string;
    companyId?: string;
    date?: string;
    projectId?: string;
    projectName?: string;
    workPackage?: string;
    materialCode?: string;
    materialName?: string;
    category?: string;
    unit?: string;
    plannedQty?: number;
    consumedQty?: number;
    variance?: number;
    variancePercent?: number;
    unitCost?: number;
    totalCost?: number;
    source?: string;
    issuedBy?: string;
    receivedBy?: string;
    warehouseLocation?: string;
    remarks?: string;
    status?: string;
}

export interface PmLaborEntry {
    id: string;
    companyId?: string;
    date?: string;
    projectId?: string;
    projectName?: string;
    workPackage?: string;
    laborCategory?: string;
    workersDeployed?: number;
    hoursWorked?: number;
    overtimeHours?: number;
    totalManhours?: number;
    plannedManhours?: number;
    variance?: number;
    hourlyRate?: number;
    overtimeRate?: number;
    totalCost?: number;
    workDescription?: string;
    shift?: string;
    efficiency?: number;
    supervisor?: string;
    remarks?: string;
}

export interface PmProjectCost {
    id: string;
    companyId?: string;
    projectId?: string;
    projectName?: string;
    projectType?: string;
    customer?: string;
    startDate?: string;
    endDate?: string;
    progress?: number;
    status?: string;
    totalBudget?: number;
    actualCost?: number;
    committedCost?: number;
    forecastedCost?: number;
    variance?: number;
    variancePercent?: number;
    costBreakdown?: any[];
    profitMargin?: number;
    actualProfit?: number;
}

export interface PmCommissioningActivity {
    id: string;
    companyId?: string;
    activityNumber?: string;
    projectId?: string;
    projectName?: string;
    equipmentSystem?: string;
    systemCode?: string;
    commissioningType?: string;
    scheduledDate?: string;
    actualDate?: string;
    duration?: number;
    status?: string;
    progress?: number;
    engineer?: string;
    clientRep?: string;
    testParameters?: any[];
    checklistItems?: any[];
    totalChecks?: number;
    passedChecks?: number;
    failedChecks?: number;
    observations?: string;
    recommendations?: string;
    certificateIssued?: boolean;
    certificateNumber?: string;
    nextActivity?: string;
    dependencies?: string[];
    attachments?: number;
}

export interface PmCustomerAcceptance {
    id: string;
    companyId?: string;
    acceptanceNumber?: string;
    projectId?: string;
    projectName?: string;
    projectType?: string;
    customer?: string;
    customerContact?: string;
    customerEmail?: string;
    acceptanceDate?: string;
    acceptanceType?: string;
    phase?: string;
    deliverables?: string[];
    acceptanceCriteria?: any[];
    totalCriteria?: number;
    criteriaMet?: number;
    criteriaPending?: number;
    documentation?: any[];
    totalDocuments?: number;
    docsSubmitted?: number;
    docsPending?: number;
    defectsList?: string[];
    punchListItems?: number;
    completedPunchItems?: number;
    trainingCompleted?: boolean;
    warrantyPeriod?: string;
    warrantyStartDate?: string;
    amcOffered?: boolean;
    amcDuration?: string;
    signedBy?: string;
    signedByDesignation?: string;
    signedDate?: string;
    witnessedBy?: string;
    overallStatus?: string;
    remarks?: string;
    attachments?: number;
}

export interface PmProjectProfitability {
    id: string;
    companyId?: string;
    projectId?: string;
    projectName?: string;
    clientName?: string;
    projectType?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
    contractValue?: number;
    actualRevenue?: number;
    revenueRecognized?: number;
    totalBudget?: number;
    actualCost?: number;
    directCosts?: any;
    indirectCosts?: any;
    grossProfit?: number;
    grossMargin?: number;
    netProfit?: number;
    netMargin?: number;
    budgetVariance?: number;
    variancePercent?: number;
    billedAmount?: number;
    outstandingAmount?: number;
    paymentStatus?: string;
    riskLevel?: string;
}

export interface PmLayoutBriefing {
    id: string;
    companyId?: string;
    briefingNumber?: string;
    projectId?: string;
    projectName?: string;
    briefingDate?: string;
    briefingTime?: string;
    location?: string;
    organizer?: string;
    status?: string;
    attendees?: Array<{ name: string; role: string; attended: boolean }>;
    agenda?: string;
    minutes?: string;
    actionItems?: string;
    attachments?: Array<{ id: string; name: string; type: string }>;
    duration?: string;
}

export interface PmProgressEntry {
    id: string;
    companyId?: string;
    date?: string;
    workPackage?: string;
    activity?: string;
    plannedWork?: string;
    actualWork?: string;
    completionPercent?: number;
    laborDeployed?: number;
    hoursWorked?: number;
    materialUsed?: string;
    equipmentUsed?: string;
    issues?: string;
    photos?: number;
    weather?: string;
    safetyIncidents?: number;
    reportedBy?: string;
    status?: string;
}

export interface Project {
    id: string;
    name: string;
    clientName: string;
    description?: string;
    projectCode?: string;
    startDate?: string;
    endDate?: string;
    status: string;
    priority: string;
    progress: number;
    budgetAllocated: number;
    budgetSpent: number;
    projectManagerId?: string;
    location?: string;
    projectType?: string;
    handoverStatus?: 'pending' | 'approved' | 'rejected' | 'n/a';
}

export interface ProjectTask {
    id: string;
    projectId: string;
    name: string;
    description?: string;
    startDate?: string;
    endDate?: string;
    status: string;
    priority: string;
    progress: number;
    assignedTo?: string[];
    parentTaskId?: string;
    subtasks?: ProjectTask[];
    dependencies?: string[];
}

export interface ProjectResource {
    id: string;
    projectId: string;
    userId: string;
    role?: string;
    allocationPercentage: number;
    startDate?: string;
    endDate?: string;
}

export interface ProjectBudget {
    id: string;
    projectId: string;
    category: string;
    budgetAllocated: number;
    budgetSpent: number;
    forecastCost: number;
}

export interface ProjectMilestone {
    id: string;
    projectId: string;
    name: string;
    dueDate?: string;
    status: string;
}

export interface TimeLog {
    id: string;
    projectId: string;
    taskId?: string;
    userId: string;
    date: string;
    hours: number;
    description?: string;
}

export interface TAClaim {
    id: string;
    date: string;
    amount: number;
    description: string;
    status: 'Approved' | 'Pending' | 'Rejected';
    projectId: string;
}

export interface EmergencySpareRequest {
    id: string;
    partId: string;
    quantity: number;
    urgency: 'Low' | 'Medium' | 'High' | 'Critical';
    status: 'Approved' | 'Pending Approval' | 'Rejected';
    requestedBy: string;
    projectId: string;
    reason: string;
}

export interface FieldScheduleItem {
    id: number;
    project: string;
    location: string;
    time: string;
    status: 'Upcoming' | 'Completed' | 'In Progress';
}

export interface Measurement {
    id: string;
    label: string;
    value: string;
    unit: string;
    description?: string;
}

export interface RoomMeasurements {
    id: string;
    roomName: string;
    measurements: Measurement[];
}

export interface Discrepancy {
    id: string;
    title: string;
    description: string;
    priority: 'High' | 'Medium' | 'Low';
    status: 'Open' | 'In Review' | 'Resolved';
    date: string;
    reportedBy: string;
}

export interface BOQItem {
    id: string;
    description: string;
    boqQty: number;
    drawingQty: number;
    status: 'Match' | 'Mismatch';
    notes?: string;
}

export interface Drawing {
    id: string;
    name: string;
    type: 'Layout' | 'Structural' | 'MEP';
    version: string;
    status: 'Pending' | 'Verified' | 'Rejected';
    uploadDate: string;
    url: string;
    notes?: string;
    projectId?: string;
}

export interface DrawingRevision {
    id: string;
    projectId: string;
    documentNumber: string;
    documentName: string;
    version: string;
    revisionDate: string;
    revisedBy: string;
    status: 'Draft' | 'Under Review' | 'Approved' | 'Superseded';
    changeDescription: string;
    changesCount: number;
    reviewedBy?: string;
    approvedDate?: string;
    previousVersion?: string;
}

export interface MEPDrawing {
    id: string;
    mepNumber: string;
    projectId: string;
    projectName: string;
    drawingType: 'Electrical' | 'Plumbing' | 'HVAC' | 'Fire Safety' | 'Drainage';
    drawingName: string;
    version: string;
    status: 'Draft' | 'Under Review' | 'Approved' | 'Shared with Site' | 'Site Work Complete';
    createdDate: string;
    createdBy: string;
    approvedDate?: string;
    siteWorkProgress: number;
    siteWorkStatus: 'Not Started' | 'In Progress' | 'Pending Inspection' | 'Completed';
    assignedTo: string;
    fileSize: string;
}

export interface SiteVisit {
    id: string;
    projectId: string;
    date: string;
    time: string;
    location: string;
    contactName: string;
    status: 'Confirmed' | 'Pending' | 'Canceled';
}

export interface CabinetMarkingTask {
    id: string;
    taskNumber: string;
    projectId: string;
    projectName: string;
    cabinetType: string;
    quantity: number;
    scheduledDate: string;
    assignedTeam: string;
    status: 'Scheduled' | 'In Progress' | 'Completed' | 'Pending Review';
    completionPercentage: number;
    markedItems: number;
    totalItems: number;
    photosUploaded: number;
    reportGenerated: boolean;
}

export interface DrawingTimeline {
    id: string;
    timelineNumber: string;
    projectId: string;
    projectName: string;
    drawingType: string;
    quantity: number;
    complexity: 'Low' | 'Medium' | 'High' | 'Very High';
    estimatedDays: number;
    startDate: string;
    targetDate: string;
    assignedDesigner: string;
    status: 'Not Started' | 'In Progress' | 'Completed' | 'Delayed';
    progress: number;
}

export interface Supervisor {
    id: string;
    name: string;
    role: string;
    exp: string;
    projects: number;
    status: 'Available' | 'Busy';
}

export interface SiteReadiness {
    projectId: string;
    isReady: boolean | null;
    lastChecked: string;
    checkList: { item: string; completed: boolean }[];
    comments?: string;
}

export interface TechnicalDocument {
    id: string;
    projectId: string;
    name: string;
    type: 'BOQ' | 'Drawing' | 'Render' | 'Spec';
    status: 'Ready' | 'Pending' | 'Missing';
    date: string;
}

export interface TechnicalBriefing {
    projectId: string;
    date: string;
    time: string;
    notes: string;
    attendees: string[];
    isCompleted: boolean;
}

export interface TechnicalDrawingTimeline {
    projectId: string;
    complexity: 'Low' | 'Medium' | 'High' | 'Complex';
    resources: number;
    startDate: string;
    estimatedDays: number;
    completionDate: string;
    isConfirmed: boolean;
}

export interface ProductionDrawing {
    id: string;
    projectId: string;
    name: string;
    version: string;
    type: 'CAD' | 'PDF' | 'Production';
    uploadedBy: string;
    date: string;
    status: 'Draft' | 'Approved';
}

export interface AccessoryItem {
    id: string;
    projectId: string;
    category: string;
    name: string;
    quantity: number;
    unit: string;
    notes: string;
}

export interface ShutterSpecs {
    projectId: string;
    glass: { type: string; thickness: string; finish: string; notes: string };
    wood: { core: string; finish: string; edgeBand: string; notes: string };
    stone: { material: string; thickness: string; edgeProfile: string; notes: string };
    metal: { material: string; gauge: string; finish: string; notes: string };
}

export interface BOMValidation {
    projectId: string;
    checks: {
        drawings: boolean;
        accessories: boolean;
        specs: boolean;
        quantities: boolean;
    };
    isSubmitted: boolean;
    submittedAt?: string;
}

export interface BOMReception {
    id: string;
    projectId: string;
    submittedBy: string;
    date: string;
    itemsCount: number;
    status: 'Pending' | 'Processing' | 'Completed';
    priority: 'High' | 'Medium' | 'Low';
}

export interface StockItem {
    id: string;
    projectId: string;
    name: string;
    category: string;
    requiredQty: number;
    availableQty: number;
    unit: string;
    status: 'Available' | 'Shortfall';
}

// --- Follow-up pass: remaining PM list features (NestJS CRUD) ---
export interface PmProjectTypeItem {
    id: string;
    companyId?: string;
    typeName: string;
    typeCode: string;
    category: string;
    description: string;
    industry: string;
    defaultDuration: string;
    budgetRange: string;
    requiredApprovals: number;
    defaultWorkflow: string;
    customFields: any[];
    projectCount: number;
    activeProjects: number;
    avgSuccessRate: number;
    totalRevenue: number;
    isActive: boolean;
    createdDate: string;
    lastModified: string;
}

export interface PmDocument {
    id: string;
    companyId?: string;
    documentNumber: string;
    projectId: string;
    projectName: string;
    documentName: string;
    documentType: string;
    category: string;
    version: string;
    uploadDate: string;
    uploadedBy: string;
    fileSize: string;
    fileFormat: string;
    status: string;
    accessLevel: string;
    reviewedBy: string;
    approvedBy: string;
    approvalDate: string;
    expiryDate: string;
    tags: string[];
    description: string;
    relatedDocuments: string[];
}

export interface PmMrpMaterial {
    id: string;
    companyId?: string;
    itemCode: string;
    itemName: string;
    category: string;
    requiredQuantity: number;
    unit: string;
    availableStock: number;
    requiredDate: string;
    status: string;
    supplier: string;
    unitCost: number;
    totalCost: number;
    leadTime: number;
    projectPhase: string;
}

export interface PmInstallationActivity {
    id: string;
    companyId?: string;
    activityNumber: string;
    projectId: string;
    projectName: string;
    equipmentItem: string;
    equipmentCode: string;
    location: string;
    zone: string;
    installationType: string;
    plannedStartDate: string;
    plannedEndDate: string;
    actualStartDate: string;
    actualEndDate: string;
    status: string;
    progress: number;
    assignedTeam: string;
    teamSize: number;
    supervisor: string;
    dependencies: string[];
    prerequisitesCompleted: boolean;
    materialAvailability: string;
    toolsRequired: string[];
    safetyChecklist: boolean;
    qualityCheckpoint: boolean;
    photos: number;
    remarks: string;
    issues: string[];
    delayReason: string;
}

export interface PmQualityInspection {
    id: string;
    companyId?: string;
    inspectionNumber: string;
    projectId: string;
    projectName: string;
    inspectionDate: string;
    inspectionType: string;
    phase: string;
    workPackage: string;
    inspectorName: string;
    inspectorId: string;
    checklist: any[];
    totalCheckPoints: number;
    passed: number;
    failed: number;
    notApplicable: number;
    pending: number;
    overallStatus: string;
    defects: number;
    criticalDefects: number;
    photos: number;
    signedOff: boolean;
    signOffBy: string;
    signOffDate: string;
    nextInspectionDate: string;
    remarks: string;
}

export interface PmResourceUtilization {
    id: string;
    companyId?: string;
    resourceId: string;
    resourceName: string;
    role: string;
    department: string;
    employeeType: string;
    totalCapacity: number;
    allocatedHours: number;
    actualHours: number;
    utilization: number;
    efficiency: number;
    billableHours: number;
    nonBillableHours: number;
    overtimeHours: number;
    leaveHours: number;
    idleHours: number;
    activeProjects: number;
    costPerHour: number;
    totalRevenue: number;
    totalCost: number;
    availability: string;
    status: string;
    currentProjects: any[];
}

export interface PmReport {
    id: string;
    companyId?: string;
    reportName: string;
    reportType: string;
    category: string;
    description: string;
    frequency: string;
    format: string;
    lastGenerated: string;
    generatedBy: string;
    projectScope: string;
    projectCount: number;
    fileSize: string;
    status: string;
}

export interface PmSiteSurvey {
    id: string;
    companyId?: string;
    surveyNumber: string;
    projectId: string;
    projectName: string;
    projectType: string;
    surveyDate: string;
    siteName: string;
    siteAddress: string;
    city: string;
    state: string;
    surveyorName: string;
    surveyorContact: string;
    status: string;
    measurements: { length: number; width: number; height: number; area: number };
    accessibility: string;
    powerAvailable: boolean;
    waterAvailable: boolean;
    drainageAvailable: boolean;
    floorLevel: string;
    ceilingType: string;
    wallCondition: string;
    ventilation: string;
    naturalLight: string;
    existingEquipment: string;
    obstacles: string;
    specialRequirements: string;
    photosCount: number;
    drawingsCount: number;
    issues: string[];
    recommendations: string[];
    estimatedBudget: number;
    completionPercent: number;
}

export interface PmWbsNode {
    id: string;
    companyId?: string;
    code: string;
    name: string;
    type: string;
    level: number;
    parentId: string | null;
    progress: number;
    status: string;
    startDate: string;
    endDate: string;
    assignedTo: string;
    estimatedHours: number;
    actualHours: number;
    budget: number;
    actualCost: number;
}

export interface PmScheduleTask {
    id: string;
    companyId?: string;
    name: string;
    startDate: string;
    endDate: string;
    progress: number;
    assignee: string;
    dependencies: string[];
    phase: string;
    status: string;
}

export interface PmDocumentApproval {
    id: string;
    companyId?: string;
    documentNumber?: string;
    documentName?: string;
    version?: string;
    documentType?: string;
    projectName?: string;
    sentToClient?: string;
    clientEmail?: string;
    sentDate?: string;
    dueDate?: string;
    status?: string;
    approvedBy?: string;
    approvalDate?: string;
    signatureUrl?: string;
    comments?: string;
    remindersSent?: number;
}

export interface PmDesignerTask {
    id: string;
    companyId?: string;
    name?: string;
    project?: string;
    assignee?: string;
    targetDate?: string;
    status?: string;
    progress?: number;
}

export interface PmResourceAllocation {
    id: string;
    companyId?: string;
    resourceId?: string;
    resourceName?: string;
    role?: string;
    projectPhase?: string;
    allocatedHours?: number;
    startDate?: string;
    endDate?: string;
    allocation?: number;
}

export interface PmCrate {
    id: string;
    companyId?: string;
    projectId?: string;
    number?: string;
    items?: number;
    designWeight?: number;
    actualWeight?: number;
    status?: string;
}

export interface PmDesignAsset {
    id: string;
    companyId?: string;
    projectId?: string;
    fileName?: string;
    category?: string;
    version?: number;
    uploadDate?: string;
    status?: string;
    thumbnailUrl?: string;
    fileUrl?: string;
    comments?: string;
    isLatest?: boolean;
}

export interface PmMaterialStatus {
    id: string;
    companyId?: string;
    projectId?: string;
    name?: string;
    totalQty?: number;
    reserved?: number;
    ordered?: number;
    received?: number;
    status?: string;
}

export interface PmMachineStatus {
    id: string;
    companyId?: string;
    projectId?: string;
    name?: string;
    type?: string;
    status?: string;
    oee?: number;
    currentJob?: string;
}

export interface PmBomItem {
    id: string;
    companyId?: string;
    projectId?: string;
    parentId?: string;
    itemId?: string;
    name?: string;
    sku?: string;
    quantity?: number;
    uom?: string;
    level?: number;
    status?: string;
}

export interface PmEquipmentCatalogItem {
    id: string;
    companyId?: string;
    code?: string;
    name?: string;
    category?: string;
    isActive?: boolean;
}

export interface PmDispatchCatalogItem {
    id: string;
    companyId?: string;
    code?: string;
    name?: string;
    weight?: number;
    volume?: number;
    isActive?: boolean;
}

export interface PmBoqLineTemplate {
    id: string;
    companyId?: string;
    item?: string;
    description?: string;
    unit?: string;
    quantity?: number;
    rate?: number;
    amount?: number;
    isValid?: boolean;
}

class ProjectManagementService {
    private bomValidations: BOMValidation[] = [
        {
            projectId: 'proj-001',
            checks: { drawings: true, accessories: true, specs: true, quantities: false },
            isSubmitted: false
        }
    ];

    private bomReceptions: BOMReception[] = [
        { id: 'BOM-001', projectId: 'proj-001', submittedBy: 'Alex Tech', date: '2025-02-01', itemsCount: 45, status: 'Pending', priority: 'High' },
        { id: 'BOM-002', projectId: 'proj-002', submittedBy: 'Sarah Design', date: '2025-02-02', itemsCount: 120, status: 'Processing', priority: 'Medium' },
    ];

    private stockItems: StockItem[] = [
        { id: 'ITM-001', projectId: 'proj-001', name: 'Plywood 18mm MR Grade', category: 'Wood', requiredQty: 50, availableQty: 120, unit: 'sheets', status: 'Available' },
        { id: 'ITM-002', projectId: 'proj-001', name: 'Laminate - White Gloss', category: 'Finish', requiredQty: 30, availableQty: 10, unit: 'sheets', status: 'Shortfall' },
        { id: 'ITM-003', projectId: 'proj-001', name: 'Hettich Soft Close Hinge', category: 'Hardware', requiredQty: 100, availableQty: 45, unit: 'pcs', status: 'Shortfall' },
        { id: 'ITM-004', projectId: 'proj-001', name: 'Fevicol SH', category: 'Adhesive', requiredQty: 20, availableQty: 50, unit: 'kg', status: 'Available' },
    ];

    // ... existing mock data stores ...
    private claims: TAClaim[] = [
        { id: 'CLM-001', date: '2023-10-25', amount: 1500, description: 'Site visit travel', status: 'Approved', projectId: 'proj-001' },
        { id: 'CLM-002', date: '2023-10-28', amount: 800, description: 'Local conveyance', status: 'Pending', projectId: 'proj-001' },
    ];

    private spareRequests: EmergencySpareRequest[] = [
        { id: 'SPR-001', partId: 'PT-123', quantity: 5, urgency: 'High', status: 'Approved', requestedBy: 'John Doe', projectId: 'proj-001', reason: 'Broken during install' },
        { id: 'SPR-002', partId: 'PT-456', quantity: 2, urgency: 'Medium', status: 'Pending Approval', requestedBy: 'Jane Smith', projectId: 'proj-001', reason: 'Missing from kit' },
    ];

    private schedule: FieldScheduleItem[] = [
        { id: 1, project: 'Metro Rail Phase 1', location: 'Site A', time: '09:00 AM', status: 'Upcoming' },
        { id: 2, project: 'Solar Power Plant', location: 'Site B', time: '02:00 PM', status: 'Upcoming' },
    ];

    private siteMeasurements: RoomMeasurements[] = [
        {
            id: 'RM-001',
            roomName: 'Kitchen',
            measurements: [
                { id: 'M-001', label: 'Wall A Length', value: '3000', unit: 'mm', description: 'North facing wall' },
                { id: 'M-002', label: 'Ceiling Height', value: '2800', unit: 'mm' },
            ]
        },
        {
            id: 'RM-002',
            roomName: 'Pantry',
            measurements: [
                { id: 'M-003', label: 'Floor Area', value: '4.5', unit: 'sqm', description: 'Tiled flooring' },
            ]
        }
    ];

    private drawings: Drawing[] = [
        // Project 1: Taj Hotel Commercial Kitchen
        { id: 'DRW-001', projectId: 'proj-001', name: 'Kitchen Equipment Layout Plan - Ground Floor', type: 'Layout', version: 'v2.1', status: 'Pending', uploadDate: '2026-02-10', url: '/drawings/taj-kitchen-layout-gf.pdf' },
        { id: 'DRW-002', projectId: 'proj-001', name: 'Kitchen Equipment Layout Plan - First Floor', type: 'Layout', version: 'v1.5', status: 'Pending', uploadDate: '2026-02-09', url: '/drawings/taj-kitchen-layout-ff.pdf' },
        { id: 'DRW-003', projectId: 'proj-001', name: 'Cold Room & Walk-in Freezer Layout', type: 'Layout', version: 'v1.2', status: 'Pending', uploadDate: '2026-02-08', url: '/drawings/taj-cold-room-layout.pdf' },
        { id: 'DRW-004', projectId: 'proj-001', name: 'Electrical Distribution - Main Panel SLD', type: 'MEP', version: 'v2.0', status: 'Verified', uploadDate: '2026-02-05', url: '/drawings/taj-electrical-sld.pdf' },
        { id: 'DRW-005', projectId: 'proj-001', name: 'Plumbing & Drainage Layout', type: 'MEP', version: 'v1.8', status: 'Pending', uploadDate: '2026-02-07', url: '/drawings/taj-plumbing-drainage.pdf' },
        { id: 'DRW-006', projectId: 'proj-001', name: 'HVAC & Kitchen Exhaust System', type: 'MEP', version: 'v1.4', status: 'Rejected', uploadDate: '2026-02-04', url: '/drawings/taj-hvac-exhaust.pdf', notes: 'CFM calculations need revision - exhaust capacity insufficient for cooking stations' },
        { id: 'DRW-007', projectId: 'proj-001', name: 'Fire Suppression System Layout', type: 'MEP', version: 'v1.0', status: 'Verified', uploadDate: '2026-02-03', url: '/drawings/taj-fire-suppression.pdf' },
        { id: 'DRW-008', projectId: 'proj-001', name: 'Structural Foundation Details', type: 'Structural', version: 'v1.2', status: 'Verified', uploadDate: '2026-01-28', url: '/drawings/taj-structural-foundation.pdf' },
        { id: 'DRW-009', projectId: 'proj-001', name: 'Equipment Load Bearing Structure', type: 'Structural', version: 'v1.0', status: 'Pending', uploadDate: '2026-02-06', url: '/drawings/taj-load-bearing.pdf' },
        { id: 'DRW-010', projectId: 'proj-001', name: 'Gas Pipeline & Safety System', type: 'MEP', version: 'v1.3', status: 'Pending', uploadDate: '2026-02-08', url: '/drawings/taj-gas-pipeline.pdf' },

        // Project 2: BigBasket Cold Storage
        { id: 'DRW-011', projectId: 'proj-002', name: 'Cold Room Layout - Zone A (-18°C)', type: 'Layout', version: 'v1.5', status: 'Pending', uploadDate: '2026-02-08', url: '/drawings/bb-cold-zone-a.pdf' },
        { id: 'DRW-012', projectId: 'proj-002', name: 'Cold Room Layout - Zone B (+4°C)', type: 'Layout', version: 'v1.3', status: 'Pending', uploadDate: '2026-02-07', url: '/drawings/bb-cold-zone-b.pdf' },
        { id: 'DRW-013', projectId: 'proj-002', name: 'Refrigeration P&ID', type: 'MEP', version: 'v2.0', status: 'Verified', uploadDate: '2026-02-05', url: '/drawings/bb-refrigeration-pid.pdf' },
        { id: 'DRW-014', projectId: 'proj-002', name: 'Compressor Room Layout', type: 'Layout', version: 'v1.1', status: 'Pending', uploadDate: '2026-02-06', url: '/drawings/bb-compressor-room.pdf' },
        { id: 'DRW-015', projectId: 'proj-002', name: 'PUF Panel Installation Details', type: 'Structural', version: 'v1.0', status: 'Pending', uploadDate: '2026-02-04', url: '/drawings/bb-puf-panel.pdf' },
    ];

    private boqItems: BOQItem[] = [
        { id: 'BOQ-001', description: 'Base Cabinet 600mm', boqQty: 12, drawingQty: 12, status: 'Match' },
        { id: 'BOQ-002', description: 'Wall Cabinet 900mm', boqQty: 8, drawingQty: 8, status: 'Match' },
        { id: 'BOQ-003', description: 'Tall Unit 2100mm', boqQty: 2, drawingQty: 3, status: 'Mismatch', notes: 'Extra unit added in layout' },
        { id: 'BOQ-004', description: 'Island Countertop', boqQty: 1, drawingQty: 1, status: 'Match' },
        { id: 'BOQ-005', description: 'Drawer Unit 450mm', boqQty: 5, drawingQty: 4, status: 'Mismatch', notes: 'Removed due to space constraint' },
    ];

    private discrepancies: Discrepancy[] = [
        { id: 'DIS-001', title: 'Tall Unit Quantity Mismatch', description: 'BOQ says 2, Drawing shows 3', priority: 'High', status: 'Open', date: '2025-01-20', reportedBy: 'Site Supervisor' },
        { id: 'DIS-002', title: 'Sink Position Conflict', description: 'Plumbing not aligned with cabinet', priority: 'Medium', status: 'In Review', date: '2025-01-19', reportedBy: 'MEP Engineer' },
        { id: 'DIS-003', title: 'Material Finish Unavailable', description: 'Selected laminate out of stock', priority: 'Low', status: 'Resolved', date: '2025-01-18', reportedBy: 'Procurement' },
    ];

    private drawingRevisions: DrawingRevision[] = [
        {
            id: '1',
            projectId: 'proj-001',
            documentNumber: 'D-2025-001',
            documentName: 'Equipment Layout Drawing',
            version: '3.0',
            revisionDate: '2025-01-20',
            revisedBy: 'Design Team',
            status: 'Approved',
            changeDescription: 'Updated kitchen equipment positions based on site measurements. Adjusted spacing for exhaust hoods.',
            changesCount: 8,
            reviewedBy: 'Project Manager',
            approvedDate: '2025-01-21',
            previousVersion: '2.0',
        }
    ];

    private mepDrawings: MEPDrawing[] = [
        {
            id: '1',
            mepNumber: 'MEP-2025-001',
            projectId: 'proj-001',
            projectName: 'Taj Hotels - Commercial Kitchen Setup',
            drawingType: 'Electrical',
            drawingName: 'Kitchen Power Distribution - Main Panel',
            version: '2.0',
            status: 'Shared with Site',
            createdDate: '2025-01-15',
            createdBy: 'MEP Designer',
            approvedDate: '2025-01-16',
            siteWorkProgress: 75,
            siteWorkStatus: 'In Progress',
            assignedTo: 'Site Supervisor - Anil Kumar',
            fileSize: '3.2 MB',
        }
    ];

    private siteVisits: SiteVisit[] = [
        { id: '1', projectId: 'proj-001', date: '2025-01-24', time: '10:00 AM', location: 'Taj Hotels', contactName: 'Client Representative', status: 'Confirmed' },
        { id: '2', projectId: 'proj-001', date: '2025-01-26', time: '02:00 PM', location: 'BigBasket', contactName: 'Site Manager', status: 'Pending' },
    ];

    private cabinetMarkingTasks: CabinetMarkingTask[] = [
        {
            id: '1',
            taskNumber: 'CM-2025-001',
            projectId: 'proj-001',
            projectName: 'Taj Hotels - Commercial Kitchen Setup',
            cabinetType: 'Wall Cabinets - Upper Level',
            quantity: 24,
            scheduledDate: '2025-01-22',
            assignedTeam: 'Installation Team A - 4 members',
            status: 'Completed',
            completionPercentage: 100,
            markedItems: 24,
            totalItems: 24,
            photosUploaded: 12,
            reportGenerated: true,
        },
        {
            id: '2',
            taskNumber: 'CM-2025-002',
            projectId: 'proj-001',
            projectName: 'Taj Hotels - Commercial Kitchen Setup',
            cabinetType: 'Base Cabinets - Floor Level',
            quantity: 18,
            scheduledDate: '2025-01-23',
            assignedTeam: 'Installation Team A - 4 members',
            status: 'In Progress',
            completionPercentage: 65,
            markedItems: 12,
            totalItems: 18,
            photosUploaded: 8,
            reportGenerated: false,
        },
        {
            id: '4',
            taskNumber: 'CM-2025-004',
            projectId: 'proj-002',
            projectName: 'BigBasket Cold Storage Facility',
            cabinetType: 'Control Panel Enclosures',
            quantity: 8,
            scheduledDate: '2025-01-26',
            assignedTeam: 'Installation Team C - 2 members',
            status: 'Pending Review',
            completionPercentage: 100,
            markedItems: 8,
            totalItems: 8,
            photosUploaded: 4,
            reportGenerated: false,
        },
    ];

    private drawingTimelines: DrawingTimeline[] = [
        {
            id: '1',
            timelineNumber: 'TL-2025-001',
            projectId: 'proj-001',
            projectName: 'Taj Hotels - Commercial Kitchen Setup',
            drawingType: 'Technical Fabrication Drawings',
            quantity: 12,
            complexity: 'High',
            estimatedDays: 14,
            startDate: '2025-01-18',
            targetDate: '2025-02-01',
            assignedDesigner: 'Technical Designer Team A',
            status: 'In Progress',
            progress: 60,
        },
        {
            id: '2',
            timelineNumber: 'TL-2025-002',
            projectId: 'proj-001',
            projectName: 'Taj Hotels - Commercial Kitchen Setup',
            drawingType: 'Assembly Drawings',
            quantity: 8,
            complexity: 'Medium',
            estimatedDays: 7,
            startDate: '2025-01-25',
            targetDate: '2025-02-01',
            assignedDesigner: 'Technical Designer Team B',
            status: 'Not Started',
            progress: 0,
        },
        {
            id: '3',
            timelineNumber: 'TL-2025-003',
            projectId: 'proj-002',
            projectName: 'BigBasket Cold Storage Facility',
            drawingType: 'Cold Room Technical Drawings',
            quantity: 15,
            complexity: 'Very High',
            estimatedDays: 21,
            startDate: '2025-01-22',
            targetDate: '2025-02-12',
            assignedDesigner: 'Senior Technical Designer',
            status: 'Not Started',
            progress: 0,
        },
    ];

    private supervisors: Supervisor[] = [
        { id: 'SUP-001', name: 'Anil Kumar', role: 'Senior Supervisor', exp: '8 years', projects: 2, status: 'Available' },
        { id: 'SUP-002', name: 'Rajesh Singh', role: 'Site Engineer', exp: '5 years', projects: 1, status: 'Available' },
        { id: 'SUP-003', name: 'Vikram Malhotra', role: 'Project Manager', exp: '12 years', projects: 4, status: 'Busy' },
    ];

    private siteReadinessRecords: SiteReadiness[] = [
        {
            projectId: 'proj-001',
            isReady: null,
            lastChecked: '2025-02-01',
            checkList: [
                { item: 'Civil work completed', completed: false },
                { item: 'Flooring installed', completed: false },
                { item: 'Power & water points available', completed: false },
                { item: 'Access for material delivery clear', completed: false },
            ],
        },
    ];

    private technicalDocuments: TechnicalDocument[] = [
        { id: '1', projectId: 'proj-001', name: 'Final_Approved_BOQ_v2.pdf', type: 'BOQ', status: 'Ready', date: '2025-01-20' },
        { id: '2', projectId: 'proj-001', name: 'Site_Measurements_Verified.pdf', type: 'Drawing', status: 'Ready', date: '2025-01-22' },
        { id: '3', projectId: 'proj-001', name: 'Kitchen_Layout_Concept_v3.jpg', type: 'Render', status: 'Ready', date: '2025-01-18' },
        { id: '4', projectId: 'proj-001', name: 'Appliance_Specifications_Sheet.pdf', type: 'Spec', status: 'Ready', date: '2025-01-19' },
        { id: '5', projectId: 'proj-002', name: 'BOQ_Rough_Draft.pdf', type: 'BOQ', status: 'Ready', date: '2025-01-25' },
    ];

    private technicalBriefings: TechnicalBriefing[] = [
        {
            projectId: 'proj-001',
            date: '2025-01-25',
            time: '10:00',
            notes: 'Reviewed site constraints and kitchen layout requirements.',
            attendees: ['Project Manager', 'Technical Lead', 'Kitchen Specialist'],
            isCompleted: true,
        },
    ];

    private technicalDrawingTimelines: TechnicalDrawingTimeline[] = [
        {
            projectId: 'proj-001',
            complexity: 'Medium',
            resources: 2,
            startDate: '2025-01-26',
            estimatedDays: 5,
            completionDate: '2025-01-31',
            isConfirmed: true,
        },
    ];

    private productionDrawings: ProductionDrawing[] = [
        {
            id: 'DWG-001',
            projectId: 'proj-001',
            name: 'Kitchen_Joinery_Detail_A.dwg',
            version: 'v1.0',
            type: 'CAD',
            uploadedBy: 'Tech Lead',
            date: '2025-01-25',
            status: 'Draft',
        },
        {
            id: 'DWG-002',
            projectId: 'proj-001',
            name: 'Wardrobe_Section_B.pdf',
            version: 'v1.0',
            type: 'PDF',
            uploadedBy: 'Tech Lead',
            date: '2025-01-25',
            status: 'Draft',
        },
    ];

    private accessoriesBOM: AccessoryItem[] = [
        {
            id: 'ACC-001',
            projectId: 'proj-001',
            category: 'Hinges',
            name: 'Soft Close Hinge 110°',
            quantity: 24,
            unit: 'pcs',
            notes: 'Blum or Hettich',
        },
        {
            id: 'ACC-002',
            projectId: 'proj-001',
            category: 'Handles',
            name: 'Brushed Nickel Bar Handle',
            quantity: 12,
            unit: 'pcs',
            notes: '128mm center',
        },
    ];

    private shutterSpecs: ShutterSpecs[] = [
        {
            projectId: 'proj-001',
            glass: { type: 'Toughened', thickness: '5mm', finish: 'Clear', notes: '' },
            wood: { core: 'MDF', finish: 'Laminate', edgeBand: '2mm PVC', notes: '' },
            stone: { material: 'Granite', thickness: '20mm', edgeProfile: 'Chamfered', notes: '' },
            metal: { material: 'SS 304', gauge: '18G', finish: 'Brushed', notes: '' },
        }
    ];

    private mockProjectResources: any[] = [
        {
            id: 'RES-001',
            projectId: 'proj-001',
            userId: 'USR-001',
            role: 'Project Manager',
            allocationPercentage: 100,
            startDate: '2024-01-01',
            endDate: '2024-12-31',
            user: {
                id: 'USR-001',
                name: 'Vikram Malhotra',
                employeeId: 'EMP-2023-001',
                email: 'vikram.m@optiforge.com',
                phone: '+91 98765 43210',
                department: 'Project Management',
                skills: ['Project Planning', 'Risk Management', 'Stakeholder Management', 'Agile'],
                avatar: '/avatars/vikram.jpg'
            }
        },
        {
            id: 'RES-002',
            projectId: 'proj-001',
            userId: 'USR-002',
            role: 'Senior Electrical Engineer',
            allocationPercentage: 80,
            startDate: '2024-01-15',
            endDate: '2024-11-30',
            user: {
                id: 'USR-002',
                name: 'Anjali Sharma',
                employeeId: 'EMP-2023-045',
                email: 'anjali.s@optiforge.com',
                phone: '+91 98765 43211',
                department: 'Engineering',
                skills: ['Electrical Design', 'AutoCAD', 'Power Systems', 'Safety Compliance'],
                avatar: '/avatars/anjali.jpg'
            }
        },
        {
            id: 'RES-003',
            projectId: 'proj-001',
            userId: 'USR-003',
            role: 'Site Supervisor',
            allocationPercentage: 100,
            startDate: '2024-02-01',
            endDate: '2024-12-31',
            user: {
                id: 'USR-003',
                name: 'Rahul Verma',
                employeeId: 'EMP-2023-089',
                email: 'rahul.v@optiforge.com',
                phone: '+91 98765 43212',
                department: 'Operations',
                skills: ['Site Supervision', 'Team Leadership', 'Quality Control', 'Safety Regulations'],
                avatar: '/avatars/rahul.jpg'
            }
        },
        {
            id: 'RES-004',
            projectId: 'proj-001',
            userId: 'USR-004',
            role: 'HVAC Specialist',
            allocationPercentage: 50,
            startDate: '2024-03-01',
            endDate: '2024-08-30',
            user: {
                id: 'USR-004',
                name: 'David Fernades',
                employeeId: 'EMP-2023-102',
                email: 'david.f@optiforge.com',
                phone: '+91 98765 43213',
                department: 'Engineering',
                skills: ['HVAC Systems', 'Thermal Analysis', 'Installation', 'Maintenance'],
                avatar: '/avatars/david.jpg'
            }
        },
        {
            id: 'RES-005',
            projectId: 'proj-001',
            userId: 'USR-005',
            role: 'Quality Inspector',
            allocationPercentage: 40,
            startDate: '2024-04-01',
            endDate: '2024-12-31',
            user: {
                id: 'USR-005',
                name: 'Priya Nair',
                employeeId: 'EMP-2023-156',
                email: 'priya.n@optiforge.com',
                phone: '+91 98765 43214',
                department: 'Quality Control',
                skills: ['Quality Assurance', 'ISO Standards', 'Inspection', 'Reporting'],
                avatar: '/avatars/priya.jpg'
            }
        },
        {
            id: 'RES-006',
            projectId: 'proj-002',
            userId: 'USR-006',
            role: 'Project Manager',
            allocationPercentage: 100,
            startDate: '2024-01-01',
            endDate: '2024-12-31',
            user: {
                id: 'USR-006',
                name: 'Suresh Raina',
                employeeId: 'EMP-2023-002',
                email: 'suresh.r@optiforge.com',
                phone: '+91 98765 43215',
                department: 'Project Management',
                skills: ['Project Coordination', 'Budgeting', 'Client Relations'],
                avatar: '/avatars/suresh.jpg'
            }
        },
        {
            id: 'RES-007',
            projectId: 'proj-002',
            userId: 'USR-007',
            role: 'Cold Storage Expert',
            allocationPercentage: 100,
            startDate: '2024-01-10',
            endDate: '2024-09-30',
            user: {
                id: 'USR-007',
                name: 'Michael Chen',
                employeeId: 'EMP-2023-210',
                email: 'michael.c@optiforge.com',
                phone: '+91 98765 43216',
                department: 'Engineering',
                skills: ['Refrigeration', 'Insulation', 'Thermal Dynamics', 'Energy Efficiency'],
                avatar: '/avatars/michael.jpg'
            }
        },
        {
            id: 'RES-008',
            projectId: 'proj-001',
            userId: 'USR-008',
            role: 'Safety Officer',
            allocationPercentage: 30,
            startDate: '2024-01-01',
            endDate: '2024-12-31',
            user: {
                id: 'USR-008',
                name: 'Karthik S',
                employeeId: 'EMP-2023-301',
                email: 'karthik.s@optiforge.com',
                phone: '+91 98765 43217',
                department: 'Safety',
                skills: ['Occupational Health', 'Risk Assessment', 'Safety Training', 'Compliance'],
                avatar: '/avatars/karthik.jpg'
            }
        },
        {
            id: 'RES-009',
            projectId: 'proj-001',
            userId: 'USR-009',
            role: 'Installation Technician',
            allocationPercentage: 100,
            startDate: '2024-06-01',
            endDate: '2024-08-31',
            user: {
                id: 'USR-009',
                name: 'Manoj Kumar',
                employeeId: 'EMP-2023-405',
                email: 'manoj.k@optiforge.com',
                phone: '+91 98765 43218',
                department: 'Operations',
                skills: ['Equipment Installation', 'Blueprint Reading', 'Tool Handling', 'Physical Endurance'],
                avatar: '/avatars/manoj.jpg'
            }
        },
        {
            id: 'RES-010',
            projectId: 'proj-001',
            userId: 'USR-010',
            role: 'Junior Designer',
            allocationPercentage: 60,
            startDate: '2024-02-01',
            endDate: '2024-10-31',
            user: {
                id: 'USR-010',
                name: 'Sarah Lee',
                employeeId: 'EMP-2023-512',
                email: 'sarah.l@optiforge.com',
                phone: '+91 98765 43219',
                department: 'Design',
                skills: ['CAD', '3D Modeling', 'Sketching', 'Material Selection'],
                avatar: '/avatars/sarah.jpg'
            }
        }
    ];


    private mockProjectBudgets: ProjectBudget[] = [
        // Project 1: Commercial Kitchen (On Track / Slightly Under)
        { id: 'BUD-001', projectId: 'proj-001', category: 'Labor', budgetAllocated: 50000, budgetSpent: 45000, forecastCost: 48000 },
        { id: 'BUD-002', projectId: 'proj-001', category: 'Materials', budgetAllocated: 120000, budgetSpent: 110000, forecastCost: 118000 },
        { id: 'BUD-003', projectId: 'proj-001', category: 'Equipment', budgetAllocated: 80000, budgetSpent: 75000, forecastCost: 78000 },
        { id: 'BUD-004', projectId: 'proj-001', category: 'Subcontractor', budgetAllocated: 30000, budgetSpent: 32000, forecastCost: 35000 }, // Overspend
        { id: 'BUD-005', projectId: 'proj-001', category: 'Logistics', budgetAllocated: 15000, budgetSpent: 12000, forecastCost: 14000 },
        { id: 'BUD-006', projectId: 'proj-001', category: 'Design', budgetAllocated: 25000, budgetSpent: 25000, forecastCost: 25000 },
        { id: 'BUD-007', projectId: 'proj-001', category: 'Contingency', budgetAllocated: 20000, budgetSpent: 5000, forecastCost: 10000 },

        // Project 2: Cold Storage (Over Budget)
        { id: 'BUD-008', projectId: 'proj-002', category: 'Labor', budgetAllocated: 40000, budgetSpent: 48000, forecastCost: 55000 }, // Significant Overspend
        { id: 'BUD-009', projectId: 'proj-002', category: 'Materials', budgetAllocated: 90000, budgetSpent: 95000, forecastCost: 100000 },
        { id: 'BUD-010', projectId: 'proj-002', category: 'Equipment', budgetAllocated: 150000, budgetSpent: 145000, forecastCost: 152000 },
        { id: 'BUD-011', projectId: 'proj-002', category: 'Subcontractor', budgetAllocated: 20000, budgetSpent: 22000, forecastCost: 24000 },
        { id: 'BUD-012', projectId: 'proj-002', category: 'Logistics', budgetAllocated: 10000, budgetSpent: 11000, forecastCost: 12000 },

        // Project 3: Industrial Kitchen (Under Budget)
        { id: 'BUD-013', projectId: 'proj-003', category: 'Labor', budgetAllocated: 60000, budgetSpent: 40000, forecastCost: 55000 },
        { id: 'BUD-014', projectId: 'proj-003', category: 'Materials', budgetAllocated: 140000, budgetSpent: 100000, forecastCost: 135000 },
        { id: 'BUD-015', projectId: 'proj-003', category: 'Equipment', budgetAllocated: 100000, budgetSpent: 60000, forecastCost: 95000 },
        { id: 'BUD-016', projectId: 'proj-003', category: 'Design', budgetAllocated: 30000, budgetSpent: 28000, forecastCost: 30000 },
    ];

    private mockProjects: Project[] = [
        {
            id: 'proj-001',
            name: 'Taj Hotel Commercial Kitchen Installation',
            clientName: 'Taj Hotels Limited',
            projectCode: 'PRJ-2024-001',
            status: 'In Progress',
            priority: 'High',
            progress: 65,
            budgetAllocated: 8500000,
            budgetSpent: 5200000,
            location: 'Mumbai',
            projectType: 'Commercial Kitchen'
        },
        {
            id: 'proj-002',
            name: 'BigBasket Cold Storage Facility',
            clientName: 'BigBasket Pvt Ltd',
            projectCode: 'PRJ-2024-002',
            status: 'In Progress',
            priority: 'High',
            progress: 45,
            budgetAllocated: 12000000,
            budgetSpent: 4800000,
            location: 'Bangalore',
            projectType: 'Cold Room'
        }
    ];

    // --- Projects ---
    async getProjects(): Promise<Project[]> {
        try {
            const response = await apiClient.get<Project[]>('/projects');
            const data = response.data || [];
            return data.length > 0 ? data : this.mockProjects;
        } catch (error) {
            console.error('API Error fetching projects, using mocks:', error);
            return this.mockProjects;
        }
    }

    async getProject(id: string): Promise<Project> {
        try {
            const response = await apiClient.get<Project>(`/projects/${id}`);
            return response.data;
        } catch (error) {
            console.error(`API Error fetching project ${id}, using mocks:`, error);
            const mock = this.mockProjects.find(p => p.id === id);
            if (mock) return mock;
            throw error;
        }
    }

    async createProject(data: any): Promise<Project> {
        const response = await apiClient.post<Project>('/projects', data);
        return response.data;
    }

    async updateProject(id: string, data: any): Promise<Project> {
        const response = await apiClient.put<Project>(`/projects/${id}`, data); // or patch
        return response.data; // Assuming patch is supported or use put
    }

    async deleteProject(id: string): Promise<void> {
        await apiClient.delete(`/projects/${id}`);
    }

    // --- Tasks ---
    async getTasks(projectId: string): Promise<ProjectTask[]> {
        const response = await apiClient.get<ProjectTask[]>(`/project-tasks?projectId=${projectId}`);
        return response.data || [];
    }

    async createTask(data: any): Promise<ProjectTask> {
        const response = await apiClient.post<ProjectTask>('/project-tasks', data);
        return response.data;
    }

    async updateTask(id: string, data: any): Promise<ProjectTask> {
        const response = await apiClient.put<ProjectTask>(`/project-tasks/${id}`, data); // Using put for now, maybe patch
        return response.data;
    }

    async deleteTask(id: string): Promise<void> {
        await apiClient.delete(`/project-tasks/${id}`);
    }

    // --- Resources ---
    async getResources(projectId: string): Promise<ProjectResource[]> {
        try {
            const response = await apiClient.get<ProjectResource[]>(`/project-resources?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            // If API returns empty, fallback to mock data
            const projectResources = this.mockProjectResources.filter(r => r.projectId === projectId);
            return projectResources;
        } catch (error) {
            console.warn('API error fetching resources, using mock data:', error);
            const projectResources = this.mockProjectResources.filter(r => r.projectId === projectId);
            return projectResources;
        }
    }

    async createResource(data: any): Promise<ProjectResource> {
        const response = await apiClient.post<ProjectResource>('/project-resources', data);
        return response.data;
    }

    async updateResource(id: string, data: any): Promise<ProjectResource> {
        const response = await apiClient.put<ProjectResource>(`/project-resources/${id}`, data);
        return response.data;
    }

    async deleteResource(id: string): Promise<void> {
        await apiClient.delete(`/project-resources/${id}`);
    }

    // Transfer a resource allocation from one project to another.
    async transferResource(data: any): Promise<any> {
        const response = await apiClient.post<any>('/project-resources/transfer', data);
        return response.data;
    }

    // Compute workload-balancing recommendations across current allocations.
    async balanceWorkload(data: any): Promise<any> {
        const response = await apiClient.post<any>('/project-resources/balance-workload', data);
        return response.data;
    }

    // Create a pending resource request (approved later into an allocation).
    async createResourceRequest(data: any): Promise<any> {
        const response = await apiClient.post<any>('/project-resource-requests', data);
        return response.data;
    }

    async getResourceRequests(projectId?: string): Promise<any[]> {
        const url = projectId
            ? `/project-resource-requests?projectId=${encodeURIComponent(projectId)}`
            : '/project-resource-requests';
        const res = await apiClient.get<any[]>(url);
        return ProjectManagementService.unwrapArray(res);
    }

    // Upsert the recorded skills for a resource.
    async saveResourceSkills(data: any): Promise<any> {
        const response = await apiClient.post<any>('/project-resource-skills', data);
        return response.data;
    }

    /** Every recorded skill set (one row per resource: { resourceId, resourceName, skills }). */
    async listResourceSkills(): Promise<Array<{ resourceId: string; resourceName?: string; skills: string[] }>> {
        const res = await apiClient.get<any[]>('/project-resource-skills');
        return ProjectManagementService.unwrapArray(res);
    }

    async getResourceSkills(resourceId: string): Promise<any> {
        const response = await apiClient.get<any>(`/project-resource-skills/${encodeURIComponent(resourceId)}`);
        return response.data;
    }

    // --- Raw list endpoints (no projectId filter) ---
    // These hit the NestJS list controllers that return a bare array (not the
    // { success, data } envelope). apiClient.get() JSON-parses the body and
    // returns it typed as ApiResponse; for a bare array the whole parsed value
    // IS the array, so we coerce defensively and always fall back to [].
    private static unwrapArray(res: unknown): any[] {
        if (Array.isArray(res)) return res as any[];
        const data = (res as { data?: unknown })?.data;
        return Array.isArray(data) ? (data as any[]) : [];
    }

    async listAllResources(): Promise<any[]> {
        const res = await apiClient.get<any[]>('/project-resources');
        return ProjectManagementService.unwrapArray(res);
    }

    async listAllMilestones(): Promise<any[]> {
        const res = await apiClient.get<any[]>('/project-milestones');
        return ProjectManagementService.unwrapArray(res);
    }

    async listAllTimeLogs(): Promise<any[]> {
        const res = await apiClient.get<any[]>('/time-logs');
        return ProjectManagementService.unwrapArray(res);
    }

    // --- Budgets ---
    async getBudgets(projectId: string): Promise<ProjectBudget[]> {
        try {
            const response = await apiClient.get<ProjectBudget[]>(`/project-budgets?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            // If API returns empty, fallback to mock data
            const budgets = this.mockProjectBudgets.filter(b => b.projectId === projectId);
            return budgets;
        } catch (error) {
            console.warn('API error fetching budgets, using mock data:', error);
            const budgets = this.mockProjectBudgets.filter(b => b.projectId === projectId);
            return budgets;
        }
    }

    async getBudgetTrend(projectId: string): Promise<Array<{ month: string; planned: number; actual: number; forecast: number }>> {
        const response = await apiClient.get<Array<{ month: string; planned: number; actual: number; forecast: number }>>(`/project-budgets/trend?projectId=${projectId}`);
        return response.data || [];
    }

    async createBudget(data: any): Promise<ProjectBudget> {
        const response = await apiClient.post<ProjectBudget>('/project-budgets', data);
        return response.data;
    }

    async updateBudget(id: string, data: any): Promise<ProjectBudget> {
        const response = await apiClient.put<ProjectBudget>(`/project-budgets/${id}`, data);
        return response.data;
    }

    async deleteBudget(id: string): Promise<void> {
        await apiClient.delete(`/project-budgets/${id}`);
    }

    // --- Milestones ---
    async getMilestones(projectId: string): Promise<ProjectMilestone[]> {
        const response = await apiClient.get<ProjectMilestone[]>(`/project-milestones?projectId=${projectId}`);
        return response.data || [];
    }

    async createMilestone(data: any): Promise<ProjectMilestone> {
        const response = await apiClient.post<ProjectMilestone>('/project-milestones', data);
        return response.data;
    }

    async updateMilestone(id: string, data: any): Promise<ProjectMilestone> {
        const response = await apiClient.put<ProjectMilestone>(`/project-milestones/${id}`, data);
        return response.data;
    }

    async deleteMilestone(id: string): Promise<void> {
        await apiClient.delete(`/project-milestones/${id}`);
    }

    // --- Time Logs ---
    async getTimeLogs(projectId: string, userId?: string): Promise<TimeLog[]> {
        let url = `/time-logs?projectId=${projectId}`;
        if (userId) url += `&userId=${userId}`;
        const response = await apiClient.get<TimeLog[]>(url);
        return response.data || [];
    }

    async createTimeLog(data: any): Promise<TimeLog> {
        const response = await apiClient.post<TimeLog>('/time-logs', data);
        return response.data;
    }

    async updateTimeLog(id: string, data: any): Promise<TimeLog> {
        const response = await apiClient.put<TimeLog>(`/time-logs/${id}`, data);
        return response.data;
    }

    async deleteTimeLog(id: string): Promise<void> {
        await apiClient.delete(`/time-logs/${id}`);
    }

    // ... existing methods ...
    // TA Settlement Methods
    async getClaims(projectId: string): Promise<TAClaim[]> {
        try {
            const response = await apiClient.get<TAClaim[]>(`/ta-claims?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            return this.claims.filter(c => c.projectId === projectId);
        } catch (error) {
            console.warn('API error fetching claims, using mock data:', error);
            return this.claims.filter(c => c.projectId === projectId);
        }
    }

    async createClaim(claim: Omit<TAClaim, 'id' | 'status'>): Promise<TAClaim> {
        // Real persistence → NestJS ta-settlement (api/v1 prefix applied by base URL).
        const saved = await this.pmModulePost<TAClaim>('/api/project-management/ta-settlement/claims', claim);
        return (saved as TAClaim) ?? ({ ...claim, id: `CLM-${Date.now()}`, status: 'Pending' } as TAClaim);
    }

    // Emergency Spares Methods
    async getSpareRequests(projectId: string): Promise<EmergencySpareRequest[]> {
        try {
            const response = await apiClient.get<EmergencySpareRequest[]>(`/spare-requests?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            return this.spareRequests.filter(r => r.projectId === projectId);
        } catch (error) {
            console.warn('API error fetching spare requests, using mock data:', error);
            return this.spareRequests.filter(r => r.projectId === projectId);
        }
    }

    async createSpareRequest(request: Omit<EmergencySpareRequest, 'id' | 'status'>): Promise<EmergencySpareRequest> {
        // Real persistence → NestJS emergency-spares (service.requestSpare).
        const r = request as any;
        const saved = await this.pmModulePost<EmergencySpareRequest>('/api/project-management/emergency-spares', {
            ...request,
            partId: r.partId ?? r.partName ?? r.part ?? '',
            urgency: r.urgency ?? r.priority ?? 'Normal',
            reason: r.reason ?? r.justification ?? '',
        });
        return (saved as EmergencySpareRequest) ?? ({ ...request, id: `SPR-${Date.now()}`, status: 'Pending Approval' } as EmergencySpareRequest);
    }

    async updateSpareRequestStatus(id: string, status: EmergencySpareRequest['status']): Promise<void> {
        // Real persistence → emergency-spares approve/reject endpoints (PUT).
        if (/reject/i.test(String(status))) {
            await this.pmModulePut<any>(`/api/project-management/emergency-spares/${id}/reject`, { rejectedBy: 'current-user', reason: '' });
        } else {
            await this.pmModulePut<any>(`/api/project-management/emergency-spares/${id}/approve`, { approvedBy: 'current-user' });
        }
    }

    // Field View Methods
    async getSchedule(): Promise<FieldScheduleItem[]> {
        try {
            const response = await apiClient.get<FieldScheduleItem[]>('/field-schedule');
            if (response.data?.length > 0) return response.data;
            return [...this.schedule];
        } catch (error) {
            console.warn('API error fetching schedule, using mock data:', error);
            return [...this.schedule];
        }
    }

    // Field engineer attendance — NestJS mobile-api (api/v1 prefix).
    //   POST /mobile-api/check-in   { engineerId, projectId, location }
    //   POST /mobile-api/check-out  { engineerId, projectId, location, workSummary }
    async checkIn(payload?: { engineerId?: string; projectId?: string; location?: { lat: number; lng: number } }): Promise<void> {
        await this.pmModulePost<any>('/mobile-api/check-in', {
            engineerId: payload?.engineerId ?? 'current-user',
            projectId: payload?.projectId ?? '',
            location: payload?.location ?? { lat: 0, lng: 0 },
        });
    }

    async checkOut(payload?: { engineerId?: string; projectId?: string; location?: { lat: number; lng: number }; workSummary?: string }): Promise<void> {
        await this.pmModulePost<any>('/mobile-api/check-out', {
            engineerId: payload?.engineerId ?? 'current-user',
            projectId: payload?.projectId ?? '',
            location: payload?.location ?? { lat: 0, lng: 0 },
            workSummary: payload?.workSummary ?? '',
        });
    }

    /** Upload a geo-tagged site photo against a project (mobile-api). */
    uploadSitePhoto(projectId: string, data: { photoUrl: string; description: string }): Promise<any> {
        return this.pmModulePost<any>(`/mobile-api/upload-photo/${projectId}`, data);
    }

    /** List persisted site photos for a project (mobile-api). */
    listSitePhotos(projectId: string): Promise<any[]> {
        return this.pmModuleGet<any[]>(`/mobile-api/photos/${projectId}`);
    }

    /** Delete a persisted site photo (mobile-api). */
    deleteSitePhoto(id: string): Promise<any> {
        return this.pmModuleDelete<any>(`/mobile-api/photo/${id}`);
    }

    async getSiteMeasurements(projectId: string): Promise<RoomMeasurements[]> {
        try {
            const response = await apiClient.get<RoomMeasurements[]>(`/site-measurements?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            return JSON.parse(JSON.stringify(this.siteMeasurements));
        } catch (error) {
            console.warn('API error fetching site measurements, using mock data:', error);
            return JSON.parse(JSON.stringify(this.siteMeasurements));
        }
    }

    async saveSiteMeasurements(projectId: string, data: RoomMeasurements[]): Promise<void> {
        // Real persistence → design-verification surveys (site measurement survey).
        await this.pmModulePost<any>('/api/design-verification/surveys', { projectId, measurements: data });
    }

    // Drawing Verification Methods
    async getDrawings(projectId: string): Promise<Drawing[]> {
        try {
            const response = await apiClient.get<Drawing[]>(`/drawings?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            // Filter mock drawings by projectId
            return this.drawings.filter(d => d.projectId === projectId);
        } catch (error) {
            console.warn('API error fetching drawings, using mock data:', error);
            // Filter mock drawings by projectId
            return this.drawings.filter(d => d.projectId === projectId);
        }
    }

    async verifyDrawing(id: string, status: 'Verified' | 'Rejected', notes?: string): Promise<void> {
        // Real persistence → design-verification drawing verify/reject (PATCH).
        await this.pmModulePatch<any>(`/api/design-verification/drawings/${id}/verify`, {
            status,
            notes: notes ?? '',
            verifiedBy: 'current-user',
        });
    }

    async getBOQItems(projectId: string): Promise<BOQItem[]> {
        try {
            const response = await apiClient.get<BOQItem[]>(`/boq-items?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            return [...this.boqItems];
        } catch (error) {
            console.warn('API error fetching BOQ items, using mock data:', error);
            return [...this.boqItems];
        }
    }

    async updateBOQItem(id: string, drawingQty: number, notes?: string): Promise<void> {
        // Real persistence → NestJS BOQ item update (PUT /api/boq/items/:itemId).
        await this.pmModulePut<any>(`/api/boq/items/${id}`, { drawingQty, actualQty: drawingQty, notes });
    }

    async getDiscrepancies(projectId: string): Promise<Discrepancy[]> {
        try {
            const response = await apiClient.get<Discrepancy[]>(`/discrepancies?projectId=${projectId}`);
            if (response.data?.length > 0) return response.data;
            return [...this.discrepancies];
        } catch (error) {
            console.warn('API error fetching discrepancies, using mock data:', error);
            return [...this.discrepancies];
        }
    }

    async createDiscrepancy(discrepancy: Omit<Discrepancy, 'id' | 'date' | 'status'>): Promise<Discrepancy> {
        // Real persistence → design-verification discrepancies (POST).
        const saved = await this.pmModulePost<Discrepancy>('/api/design-verification/discrepancies', discrepancy);
        return (saved as Discrepancy) ?? ({
            ...discrepancy,
            id: `DIS-${Math.floor(Math.random() * 1000)}`,
            date: new Date().toISOString().split('T')[0],
            status: 'Open',
        } as Discrepancy);
    }

    // Site Visit Schedule
    async getSiteVisits(projectId: string): Promise<SiteVisit[]> {
        return this.siteVisits.filter(v => v.projectId === projectId);
    }

    // Drawing Revisions
    async getDrawingRevisions(projectId: string): Promise<DrawingRevision[]> {
        return this.drawingRevisions.filter(r => r.projectId === projectId);
    }

    // MEP Drawing Management
    async getMEPDrawings(projectId: string): Promise<MEPDrawing[]> {
        return this.mepDrawings.filter(d => d.projectId === projectId);
    }

    // Cabinet Marking
    async getCabinetMarkingTasks(projectId: string): Promise<CabinetMarkingTask[]> {
        return this.cabinetMarkingTasks.filter(t => t.projectId === projectId);
    }

    // Drawing Timelines
    async getDrawingTimelines(projectId: string): Promise<DrawingTimeline[]> {
        return this.drawingTimelines.filter(t => t.projectId === projectId);
    }

    // Team Assignment
    async getSupervisors(): Promise<Supervisor[]> {
        return this.supervisors;
    }

    // Site Readiness
    async getSiteReadiness(projectId: string): Promise<SiteReadiness | null> {
        return this.siteReadinessRecords.find(r => r.projectId === projectId) || null;
    }

    async updateSiteReadiness(record: SiteReadiness): Promise<void> {
        const index = this.siteReadinessRecords.findIndex(r => r.projectId === record.projectId);
        if (index >= 0) {
            this.siteReadinessRecords[index] = record;
        } else {
            this.siteReadinessRecords.push(record);
        }
    }

    // Technical Sharing
    async getTechnicalDocuments(projectId: string): Promise<TechnicalDocument[]> {
        return this.technicalDocuments.filter(d => d.projectId === projectId);
    }

    // Technical Briefing
    async getTechnicalBriefing(projectId: string): Promise<TechnicalBriefing | null> {
        return this.technicalBriefings.find(b => b.projectId === projectId) || null;
    }

    async updateTechnicalBriefing(briefing: TechnicalBriefing): Promise<void> {
        const index = this.technicalBriefings.findIndex(b => b.projectId === briefing.projectId);
        if (index >= 0) {
            this.technicalBriefings[index] = briefing;
        } else {
            this.technicalBriefings.push(briefing);
        }
    }

    // Technical Timeline (Drawings)
    async getDrawingTimeline(projectId: string): Promise<TechnicalDrawingTimeline | null> {
        return this.technicalDrawingTimelines.find(t => t.projectId === projectId) || null;
    }

    async updateDrawingTimeline(timeline: TechnicalDrawingTimeline): Promise<void> {
        const index = this.technicalDrawingTimelines.findIndex(t => t.projectId === timeline.projectId);
        if (index >= 0) {
            this.technicalDrawingTimelines[index] = timeline;
        } else {
            this.technicalDrawingTimelines.push(timeline);
        }
    }

    // Production Drawings
    async getProductionDrawings(projectId: string): Promise<ProductionDrawing[]> {
        return this.productionDrawings.filter(d => d.projectId === projectId);
    }

    async addProductionDrawing(drawing: ProductionDrawing): Promise<void> {
        this.productionDrawings.push(drawing);
    }

    async deleteProductionDrawing(id: string): Promise<void> {
        this.productionDrawings = this.productionDrawings.filter(d => d.id !== id);
    }

    // Accessories BOM
    async getAccessoriesBOM(projectId: string): Promise<AccessoryItem[]> {
        return this.accessoriesBOM.filter(i => i.projectId === projectId);
    }

    async addAccessoryItem(item: AccessoryItem): Promise<void> {
        this.accessoriesBOM.push(item);
    }

    async deleteAccessoryItem(id: string): Promise<void> {
        this.accessoriesBOM = this.accessoriesBOM.filter(i => i.id !== id);
    }

    // Shutter Specs
    async getShutterSpecs(projectId: string): Promise<ShutterSpecs | null> {
        return this.shutterSpecs.find(s => s.projectId === projectId) || null;
    }

    async updateShutterSpecs(specs: ShutterSpecs): Promise<void> {
        const index = this.shutterSpecs.findIndex(s => s.projectId === specs.projectId);
        if (index >= 0) {
            this.shutterSpecs[index] = specs;
        } else {
            this.shutterSpecs.push(specs);
        }
    }

    // BOM Validation
    async getBOMValidation(projectId: string): Promise<BOMValidation | null> {
        return this.bomValidations.find(v => v.projectId === projectId) || null;
    }

    async updateBOMValidation(validation: BOMValidation): Promise<void> {
        const index = this.bomValidations.findIndex(v => v.projectId === validation.projectId);
        if (index >= 0) {
            this.bomValidations[index] = validation;
        } else {
            this.bomValidations.push(validation);
        }
    }

    // BOM Reception
    async getBOMReceptions(projectId?: string): Promise<BOMReception[]> {
        if (projectId) {
            return this.bomReceptions.filter(r => r.projectId === projectId);
        }
        return this.bomReceptions;
    }

    async updateBOMReception(reception: BOMReception): Promise<void> {
        const index = this.bomReceptions.findIndex(r => r.id === reception.id);
        if (index >= 0) {
            this.bomReceptions[index] = reception;
        } else {
            this.bomReceptions.push(reception);
        }
    }

    // Stock Check
    async getStockItems(projectId: string): Promise<StockItem[]> {
        return this.stockItems.filter(i => i.projectId === projectId);
    }

    async updateStockItems(items: StockItem[]): Promise<void> {
        for (const item of items) {
            const index = this.stockItems.findIndex(i => i.id === item.id);
            if (index >= 0) {
                this.stockItems[index] = item;
            } else {
                this.stockItems.push(item);
            }
        }
    }

    async updateHandoverStatus(projectId: string, status: string): Promise<void> {
        const project = this.mockProjects.find(p => p.id === projectId);
        if (project) {
            project.handoverStatus = status as any;
        }
    }

    async getAttachments(projectId: string, category?: string): Promise<any[]> {
        const query = category ? `?category=${encodeURIComponent(category)}` : '';
        const response = await apiClient.get<any[]>(`/api/project-attachments/${projectId}${query}`);
        return response.data;
    }

    async uploadAttachment(projectId: string, data: any): Promise<any> {
        return apiClient.post(`/api/project-attachments/${projectId}`, data);
    }

    async deleteAttachment(id: string): Promise<void> {
        await apiClient.delete(`/api/project-attachments/${id}`);
    }

    async getUploadUrl(fileName: string, contentType: string): Promise<{ url: string; key: string }> {
        const response = await apiClient.post<{ url: string; key: string }>(
            '/api/project-attachments/simulate-upload',
            { fileName, contentType },
        );
        return response.data;
    }

    // --- Project Management module settings (NestJS) ---
    async getPmSettings(companyId = 'default'): Promise<PmSettings | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/settings?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return null;
            return (await res.json()) as PmSettings;
        } catch (error) {
            console.error('Error fetching PM settings:', error);
            return null;
        }
    }

    async savePmSettings(data: Partial<PmSettings>, companyId = 'default'): Promise<PmSettings | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/settings?companyId=${encodeURIComponent(companyId)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`PUT settings failed: ${res.status}`);
            return (await res.json()) as PmSettings;
        } catch (error) {
            console.error('Error saving PM settings:', error);
            return null;
        }
    }

    async resetPmSettings(companyId = 'default'): Promise<PmSettings | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/settings/reset?companyId=${encodeURIComponent(companyId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
            });
            if (!res.ok) throw new Error(`Reset settings failed: ${res.status}`);
            return (await res.json()) as PmSettings;
        } catch (error) {
            console.error('Error resetting PM settings:', error);
            return null;
        }
    }

    // --- Project templates (NestJS) ---
    async listPmTemplates(companyId = 'default'): Promise<PmTemplate[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/templates?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? (data as PmTemplate[]) : [];
        } catch (error) {
            console.error('Error fetching PM templates:', error);
            return [];
        }
    }

    async createPmTemplate(data: Partial<PmTemplate>): Promise<PmTemplate | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/templates`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`POST template failed: ${res.status}`);
            return (await res.json()) as PmTemplate;
        } catch (error) {
            console.error('Error creating PM template:', error);
            return null;
        }
    }

    async updatePmTemplate(id: string, data: Partial<PmTemplate>): Promise<PmTemplate | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/templates/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`PUT template failed: ${res.status}`);
            return (await res.json()) as PmTemplate;
        } catch (error) {
            console.error('Error updating PM template:', error);
            return null;
        }
    }

    async deletePmTemplate(id: string): Promise<void> {
        try {
            await fetchWithAuth(`${API_BASE_URL}/project-management/templates/${id}`, { method: 'DELETE' });
        } catch (error) {
            console.error('Error deleting PM template:', error);
        }
    }

    // --- Milestone templates (NestJS) ---
    async listMilestoneTemplates(companyId = 'default'): Promise<PmMilestoneTemplate[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/milestone-templates?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? (data as PmMilestoneTemplate[]) : [];
        } catch (error) {
            console.error('Error fetching milestone templates:', error);
            return [];
        }
    }

    async createMilestoneTemplate(data: Partial<PmMilestoneTemplate>): Promise<PmMilestoneTemplate | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/milestone-templates`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`POST milestone template failed: ${res.status}`);
            return (await res.json()) as PmMilestoneTemplate;
        } catch (error) {
            console.error('Error creating milestone template:', error);
            return null;
        }
    }

    async updateMilestoneTemplate(id: string, data: Partial<PmMilestoneTemplate>): Promise<PmMilestoneTemplate | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/milestone-templates/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`PUT milestone template failed: ${res.status}`);
            return (await res.json()) as PmMilestoneTemplate;
        } catch (error) {
            console.error('Error updating milestone template:', error);
            return null;
        }
    }

    async deleteMilestoneTemplate(id: string): Promise<void> {
        try {
            await fetchWithAuth(`${API_BASE_URL}/project-management/milestone-templates/${id}`, { method: 'DELETE' });
        } catch (error) {
            console.error('Error deleting milestone template:', error);
        }
    }

    // --- Change orders (NestJS CRUD) ---
    async listChangeOrders(companyId = 'default'): Promise<PmChangeOrder[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/change-orders?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? (data as PmChangeOrder[]) : [];
        } catch (error) {
            console.error('Error fetching change orders:', error);
            return [];
        }
    }

    async createChangeOrder(data: Partial<PmChangeOrder>): Promise<PmChangeOrder | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/change-orders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`POST change-order failed: ${res.status}`);
            return (await res.json()) as PmChangeOrder;
        } catch (error) {
            console.error('Error creating change order:', error);
            return null;
        }
    }

    async deleteChangeOrder(id: string): Promise<void> {
        try {
            await fetchWithAuth(`${API_BASE_URL}/project-management/change-orders/${id}`, { method: 'DELETE' });
        } catch (error) {
            console.error('Error deleting change order:', error);
        }
    }

    // --- Deliverables (NestJS CRUD) ---
    async listDeliverables(companyId = 'default'): Promise<PmDeliverable[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/deliverables?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? (data as PmDeliverable[]) : [];
        } catch (error) {
            console.error('Error fetching deliverables:', error);
            return [];
        }
    }

    async createDeliverable(data: Partial<PmDeliverable>): Promise<PmDeliverable | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/deliverables`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`POST deliverable failed: ${res.status}`);
            return (await res.json()) as PmDeliverable;
        } catch (error) {
            console.error('Error creating deliverable:', error);
            return null;
        }
    }

    async updateDeliverable(id: string, data: Partial<PmDeliverable>): Promise<PmDeliverable | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/deliverables/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`PUT deliverable failed: ${res.status}`);
            return (await res.json()) as PmDeliverable;
        } catch (error) {
            console.error('Error updating deliverable:', error);
            return null;
        }
    }

    async deleteDeliverable(id: string): Promise<void> {
        try {
            await fetchWithAuth(`${API_BASE_URL}/project-management/deliverables/${id}`, { method: 'DELETE' });
        } catch (error) {
            console.error('Error deleting deliverable:', error);
        }
    }

    // --- Issues & risks (NestJS CRUD) ---
    async listProjectIssues(companyId = 'default'): Promise<PmProjectIssue[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/issues?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? (data as PmProjectIssue[]) : [];
        } catch (error) {
            console.error('Error fetching project issues:', error);
            return [];
        }
    }

    async createProjectIssue(data: Partial<PmProjectIssue>): Promise<PmProjectIssue | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/issues`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`POST issue failed: ${res.status}`);
            return (await res.json()) as PmProjectIssue;
        } catch (error) {
            console.error('Error creating project issue:', error);
            return null;
        }
    }

    async deleteProjectIssue(id: string): Promise<void> {
        try {
            await fetchWithAuth(`${API_BASE_URL}/project-management/issues/${id}`, { method: 'DELETE' });
        } catch (error) {
            console.error('Error deleting project issue:', error);
        }
    }

    // --- Analytics summary (NestJS, aggregated) ---
    async getPmAnalyticsSummary(): Promise<PmAnalyticsSummary | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/analytics/summary`);
            if (!res.ok) return null;
            return (await res.json()) as PmAnalyticsSummary;
        } catch (error) {
            console.error('Error fetching PM analytics summary:', error);
            return null;
        }
    }

    // --- Generic CRUD helper for new PM list features ---
    private async pmList<T>(feature: string, companyId = 'default'): Promise<T[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/${feature}?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? (data as T[]) : [];
        } catch (error) {
            console.error(`Error fetching ${feature}:`, error);
            return [];
        }
    }

    private async pmCreate<T>(feature: string, data: Partial<T>): Promise<T | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/${feature}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`POST ${feature} failed: ${res.status}`);
            return (await res.json()) as T;
        } catch (error) {
            console.error(`Error creating ${feature}:`, error);
            return null;
        }
    }

    private async pmUpdate<T>(feature: string, id: string, data: Partial<T>): Promise<T | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/${feature}/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`PUT ${feature} failed: ${res.status}`);
            return (await res.json()) as T;
        } catch (error) {
            console.error(`Error updating ${feature}:`, error);
            return null;
        }
    }

    private async pmDelete(feature: string, id: string): Promise<void> {
        try {
            await fetchWithAuth(`${API_BASE_URL}/project-management/${feature}/${id}`, { method: 'DELETE' });
        } catch (error) {
            console.error(`Error deleting ${feature}:`, error);
        }
    }

    // Site issues
    listSiteIssues(companyId = 'default') { return this.pmList<PmSiteIssue>('site-issues', companyId); }
    createSiteIssue(data: Partial<PmSiteIssue>) { return this.pmCreate<PmSiteIssue>('site-issues', data); }
    updateSiteIssue(id: string, data: Partial<PmSiteIssue>) { return this.pmUpdate<PmSiteIssue>('site-issues', id, data); }
    deleteSiteIssue(id: string) { return this.pmDelete('site-issues', id); }

    // Material consumption
    listMaterialConsumption(companyId = 'default') { return this.pmList<PmMaterialConsumption>('material-consumption', companyId); }
    createMaterialConsumption(data: Partial<PmMaterialConsumption>) { return this.pmCreate<PmMaterialConsumption>('material-consumption', data); }
    updateMaterialConsumption(id: string, data: Partial<PmMaterialConsumption>) { return this.pmUpdate<PmMaterialConsumption>('material-consumption', id, data); }
    deleteMaterialConsumption(id: string) { return this.pmDelete('material-consumption', id); }
    /** Persist multiple consumption records in one call (POST /material-consumption/bulk). */
    async bulkCreateMaterialConsumption(items: Partial<PmMaterialConsumption>[]): Promise<PmMaterialConsumption[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/material-consumption/bulk`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items }),
            });
            if (!res.ok) throw new Error(`Bulk create material-consumption failed: ${res.status}`);
            const data = await res.json();
            return Array.isArray(data) ? (data as PmMaterialConsumption[]) : [];
        } catch (error) {
            console.error('Error bulk-creating material consumption:', error);
            throw error;
        }
    }

    // Labor tracking
    listLaborEntries(companyId = 'default') { return this.pmList<PmLaborEntry>('labor-tracking', companyId); }
    createLaborEntry(data: Partial<PmLaborEntry>) { return this.pmCreate<PmLaborEntry>('labor-tracking', data); }
    updateLaborEntry(id: string, data: Partial<PmLaborEntry>) { return this.pmUpdate<PmLaborEntry>('labor-tracking', id, data); }
    deleteLaborEntry(id: string) { return this.pmDelete('labor-tracking', id); }

    // Project costing
    listProjectCosts(companyId = 'default') { return this.pmList<PmProjectCost>('project-costing', companyId); }
    createProjectCost(data: Partial<PmProjectCost>) { return this.pmCreate<PmProjectCost>('project-costing', data); }
    updateProjectCost(id: string, data: Partial<PmProjectCost>) { return this.pmUpdate<PmProjectCost>('project-costing', id, data); }
    deleteProjectCost(id: string) { return this.pmDelete('project-costing', id); }

    // Commissioning
    listCommissioningActivities(companyId = 'default') { return this.pmList<PmCommissioningActivity>('commissioning', companyId); }
    createCommissioningActivity(data: Partial<PmCommissioningActivity>) { return this.pmCreate<PmCommissioningActivity>('commissioning', data); }
    updateCommissioningActivity(id: string, data: Partial<PmCommissioningActivity>) { return this.pmUpdate<PmCommissioningActivity>('commissioning', id, data); }
    deleteCommissioningActivity(id: string) { return this.pmDelete('commissioning', id); }

    // Customer acceptance
    listCustomerAcceptances(companyId = 'default') { return this.pmList<PmCustomerAcceptance>('customer-acceptance', companyId); }
    createCustomerAcceptance(data: Partial<PmCustomerAcceptance>) { return this.pmCreate<PmCustomerAcceptance>('customer-acceptance', data); }
    updateCustomerAcceptance(id: string, data: Partial<PmCustomerAcceptance>) { return this.pmUpdate<PmCustomerAcceptance>('customer-acceptance', id, data); }
    deleteCustomerAcceptance(id: string) { return this.pmDelete('customer-acceptance', id); }

    // Profitability
    listProfitability(companyId = 'default') { return this.pmList<PmProjectProfitability>('profitability', companyId); }
    createProfitability(data: Partial<PmProjectProfitability>) { return this.pmCreate<PmProjectProfitability>('profitability', data); }
    updateProfitability(id: string, data: Partial<PmProjectProfitability>) { return this.pmUpdate<PmProjectProfitability>('profitability', id, data); }
    deleteProfitability(id: string) { return this.pmDelete('profitability', id); }

    // Briefings
    listBriefings(companyId = 'default') { return this.pmList<PmLayoutBriefing>('briefings', companyId); }
    createBriefing(data: Partial<PmLayoutBriefing>) { return this.pmCreate<PmLayoutBriefing>('briefings', data); }
    updateBriefing(id: string, data: Partial<PmLayoutBriefing>) { return this.pmUpdate<PmLayoutBriefing>('briefings', id, data); }
    deleteBriefing(id: string) { return this.pmDelete('briefings', id); }

    // Progress entries
    listProgressEntries(companyId = 'default') { return this.pmList<PmProgressEntry>('progress', companyId); }
    createProgressEntry(data: Partial<PmProgressEntry>) { return this.pmCreate<PmProgressEntry>('progress', data); }
    updateProgressEntry(id: string, data: Partial<PmProgressEntry>) { return this.pmUpdate<PmProgressEntry>('progress', id, data); }
    deleteProgressEntry(id: string) { return this.pmDelete('progress', id); }

    // Project types (catalog)
    listPmProjectTypes(companyId = 'default') { return this.pmList<PmProjectTypeItem>('project-types', companyId); }
    createPmProjectType(data: Partial<PmProjectTypeItem>) { return this.pmCreate<PmProjectTypeItem>('project-types', data); }
    updatePmProjectType(id: string, data: Partial<PmProjectTypeItem>) { return this.pmUpdate<PmProjectTypeItem>('project-types', id, data); }
    deletePmProjectType(id: string) { return this.pmDelete('project-types', id); }

    // Project categories (categories tab on the project-types page)
    listPmProjectCategories(companyId = 'default') { return this.pmList<any>('project-categories', companyId); }
    createPmProjectCategory(data: Partial<any>) { return this.pmCreate<any>('project-categories', data); }
    updatePmProjectCategory(id: string, data: Partial<any>) { return this.pmUpdate<any>('project-categories', id, data); }
    deletePmProjectCategory(id: string) { return this.pmDelete('project-categories', id); }

    // Documents
    listPmDocuments(companyId = 'default') { return this.pmList<PmDocument>('documents', companyId); }
    createPmDocument(data: Partial<PmDocument>) { return this.pmCreate<PmDocument>('documents', data); }
    updatePmDocument(id: string, data: Partial<PmDocument>) { return this.pmUpdate<PmDocument>('documents', id, data); }
    deletePmDocument(id: string) { return this.pmDelete('documents', id); }

    // MRP materials
    listMrpMaterials(companyId = 'default') { return this.pmList<PmMrpMaterial>('mrp', companyId); }
    createMrpMaterial(data: Partial<PmMrpMaterial>) { return this.pmCreate<PmMrpMaterial>('mrp', data); }
    updateMrpMaterial(id: string, data: Partial<PmMrpMaterial>) { return this.pmUpdate<PmMrpMaterial>('mrp', id, data); }
    deleteMrpMaterial(id: string) { return this.pmDelete('mrp', id); }

    // MRP actions: PO shell from shortfall, demand forecast, aggregated report.
    async generateMrpPo(id: string, data: { supplier?: string; requestedBy?: string } = {}): Promise<any | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/mrp/${encodeURIComponent(id)}/generate-po`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            if (!res.ok) throw new Error(`Generate PO failed: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error('Error generating MRP PO:', error);
            return null;
        }
    }

    async getMrpForecast(id: string, periods = 6): Promise<any | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/mrp/${encodeURIComponent(id)}/forecast?periods=${periods}`);
            if (!res.ok) throw new Error(`Forecast failed: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error('Error fetching MRP forecast:', error);
            return null;
        }
    }

    async getMrpReport(companyId = 'default'): Promise<any | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/mrp/report?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) throw new Error(`MRP report failed: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error('Error fetching MRP report:', error);
            return null;
        }
    }

    // Installation tracking
    listInstallationActivities(companyId = 'default') { return this.pmList<PmInstallationActivity>('installation-tracking', companyId); }
    createInstallationActivity(data: Partial<PmInstallationActivity>) { return this.pmCreate<PmInstallationActivity>('installation-tracking', data); }
    updateInstallationActivity(id: string, data: Partial<PmInstallationActivity>) { return this.pmUpdate<PmInstallationActivity>('installation-tracking', id, data); }
    deleteInstallationActivity(id: string) { return this.pmDelete('installation-tracking', id); }

    // Quality inspections
    listQualityInspections(companyId = 'default') { return this.pmList<PmQualityInspection>('quality-inspection', companyId); }
    createQualityInspection(data: Partial<PmQualityInspection>) { return this.pmCreate<PmQualityInspection>('quality-inspection', data); }
    updateQualityInspection(id: string, data: Partial<PmQualityInspection>) { return this.pmUpdate<PmQualityInspection>('quality-inspection', id, data); }
    deleteQualityInspection(id: string) { return this.pmDelete('quality-inspection', id); }

    // Resource utilization
    listResourceUtilization(companyId = 'default') { return this.pmList<PmResourceUtilization>('resource-utilization', companyId); }
    createResourceUtilization(data: Partial<PmResourceUtilization>) { return this.pmCreate<PmResourceUtilization>('resource-utilization', data); }
    updateResourceUtilization(id: string, data: Partial<PmResourceUtilization>) { return this.pmUpdate<PmResourceUtilization>('resource-utilization', id, data); }
    deleteResourceUtilization(id: string) { return this.pmDelete('resource-utilization', id); }

    // Reports
    listPmReports(companyId = 'default') { return this.pmList<PmReport>('reports', companyId); }
    createPmReport(data: Partial<PmReport>) { return this.pmCreate<PmReport>('reports', data); }
    updatePmReport(id: string, data: Partial<PmReport>) { return this.pmUpdate<PmReport>('reports', id, data); }
    deletePmReport(id: string) { return this.pmDelete('reports', id); }

    // Report templates (create / customize on the reports page)
    listPmReportTemplates(companyId = 'default') { return this.pmList<any>('report-templates', companyId); }
    createPmReportTemplate(data: Partial<any>) { return this.pmCreate<any>('report-templates', data); }
    updatePmReportTemplate(id: string, data: Partial<any>) { return this.pmUpdate<any>('report-templates', id, data); }
    deletePmReportTemplate(id: string) { return this.pmDelete('report-templates', id); }

    // Site surveys
    listPmSiteSurveys(companyId = 'default') { return this.pmList<PmSiteSurvey>('site-survey', companyId); }
    createPmSiteSurvey(data: Partial<PmSiteSurvey>) { return this.pmCreate<PmSiteSurvey>('site-survey', data); }
    updatePmSiteSurvey(id: string, data: Partial<PmSiteSurvey>) { return this.pmUpdate<PmSiteSurvey>('site-survey', id, data); }
    deletePmSiteSurvey(id: string) { return this.pmDelete('site-survey', id); }

    // WBS nodes
    listWbsNodes(companyId = 'default') { return this.pmList<PmWbsNode>('wbs', companyId); }
    createWbsNode(data: Partial<PmWbsNode>) { return this.pmCreate<PmWbsNode>('wbs', data); }
    updateWbsNode(id: string, data: Partial<PmWbsNode>) { return this.pmUpdate<PmWbsNode>('wbs', id, data); }
    deleteWbsNode(id: string) { return this.pmDelete('wbs', id); }

    // Schedule tasks
    listScheduleTasks(companyId = 'default') { return this.pmList<PmScheduleTask>('schedule', companyId); }
    createScheduleTask(data: Partial<PmScheduleTask>) { return this.pmCreate<PmScheduleTask>('schedule', data); }
    updateScheduleTask(id: string, data: Partial<PmScheduleTask>) { return this.pmUpdate<PmScheduleTask>('schedule', id, data); }
    deleteScheduleTask(id: string) { return this.pmDelete('schedule', id); }

    // Convenience list aliases used by the projects/planning pages.
    listWbs(companyId = 'default') { return this.pmList<any>('wbs', companyId); }
    listSchedule(companyId = 'default') { return this.pmList<any>('schedule', companyId); }
    listCharter(companyId = 'default') { return this.pmList<any>('charter', companyId); }
    createWbs(data: Partial<any>) { return this.pmCreate<any>('wbs', data); }
    updateWbs(id: string, data: Partial<any>) { return this.pmUpdate<any>('wbs', id, data); }
    deleteWbs(id: string) { return this.pmDelete('wbs', id); }
    createSchedule(data: Partial<any>) { return this.pmCreate<any>('schedule', data); }
    updateSchedule(id: string, data: Partial<any>) { return this.pmUpdate<any>('schedule', id, data); }
    deleteSchedule(id: string) { return this.pmDelete('schedule', id); }
    createCharter(data: Partial<any>) { return this.pmCreate<any>('charter', data); }
    updateCharter(id: string, data: Partial<any>) { return this.pmUpdate<any>('charter', id, data); }
    deleteCharter(id: string) { return this.pmDelete('charter', id); }

    // Scope (projects/planning/scope)
    listScope(companyId = 'default') { return this.pmList<any>('scope', companyId); }
    createScope(data: Partial<any>) { return this.pmCreate<any>('scope', data); }
    updateScope(id: string, data: Partial<any>) { return this.pmUpdate<any>('scope', id, data); }
    deleteScope(id: string) { return this.pmDelete('scope', id); }

    // Kanban (projects/execution/kanban)
    listKanban(companyId = 'default') { return this.pmList<any>('kanban', companyId); }
    createKanban(data: Partial<any>) { return this.pmCreate<any>('kanban', data); }
    updateKanban(id: string, data: Partial<any>) { return this.pmUpdate<any>('kanban', id, data); }
    deleteKanban(id: string) { return this.pmDelete('kanban', id); }

    // Earned value (projects/tracking/earned-value)
    listEarnedValue(companyId = 'default') { return this.pmList<any>('earned-value', companyId); }
    createEarnedValue(data: Partial<any>) { return this.pmCreate<any>('earned-value', data); }
    updateEarnedValue(id: string, data: Partial<any>) { return this.pmUpdate<any>('earned-value', id, data); }
    deleteEarnedValue(id: string) { return this.pmDelete('earned-value', id); }

    // Project tasks (projects/execution/tasks) — top-level project-tasks controller
    async listProjectTasks(companyId = 'default'): Promise<any[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-tasks?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? data : (data?.data ?? []);
        } catch (error) {
            console.error('Error fetching project-tasks:', error);
            return [];
        }
    }

    // Project budgets (projects/finance/budget) — top-level project-budgets controller
    async listProjectBudgets(companyId = 'default'): Promise<any[]> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-budgets?companyId=${encodeURIComponent(companyId)}`);
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? data : (data?.data ?? []);
        } catch (error) {
            console.error('Error fetching project-budgets:', error);
            return [];
        }
    }

    // Document approvals (documents/approvals)
    listDocumentApprovals(companyId = 'default') { return this.pmList<PmDocumentApproval>('document-approvals', companyId); }
    createDocumentApproval(data: Partial<PmDocumentApproval>) { return this.pmCreate<PmDocumentApproval>('document-approvals', data); }
    updateDocumentApproval(id: string, data: Partial<PmDocumentApproval>) { return this.pmUpdate<PmDocumentApproval>('document-approvals', id, data); }
    deleteDocumentApproval(id: string) { return this.pmDelete('document-approvals', id); }

    // Designer tasks (technical/workload)
    listDesignerTasks(companyId = 'default') { return this.pmList<PmDesignerTask>('designer-tasks', companyId); }
    createDesignerTask(data: Partial<PmDesignerTask>) { return this.pmCreate<PmDesignerTask>('designer-tasks', data); }
    updateDesignerTask(id: string, data: Partial<PmDesignerTask>) { return this.pmUpdate<PmDesignerTask>('designer-tasks', id, data); }
    deleteDesignerTask(id: string) { return this.pmDelete('designer-tasks', id); }

    // Resource allocations (resource-scheduling/allocation)
    listResourceAllocations(companyId = 'default') { return this.pmList<PmResourceAllocation>('resource-allocations', companyId); }
    createResourceAllocation(data: Partial<PmResourceAllocation>) { return this.pmCreate<PmResourceAllocation>('resource-allocations', data); }
    updateResourceAllocation(id: string, data: Partial<PmResourceAllocation>) { return this.pmUpdate<PmResourceAllocation>('resource-allocations', id, data); }
    deleteResourceAllocation(id: string) { return this.pmDelete('resource-allocations', id); }

    // Packaging crates ([id]/packaging)
    listCrates(companyId = 'default') { return this.pmList<PmCrate>('crates', companyId); }
    createCrate(data: Partial<PmCrate>) { return this.pmCreate<PmCrate>('crates', data); }
    updateCrate(id: string, data: Partial<PmCrate>) { return this.pmUpdate<PmCrate>('crates', id, data); }
    deleteCrate(id: string) { return this.pmDelete('crates', id); }

    // Design assets ([id]/design-assets)
    listDesignAssets(companyId = 'default') { return this.pmList<PmDesignAsset>('design-assets', companyId); }
    createDesignAsset(data: Partial<PmDesignAsset>) { return this.pmCreate<PmDesignAsset>('design-assets', data); }
    updateDesignAsset(id: string, data: Partial<PmDesignAsset>) { return this.pmUpdate<PmDesignAsset>('design-assets', id, data); }
    deleteDesignAsset(id: string) { return this.pmDelete('design-assets', id); }

    // Material status ([id]/procurement)
    listMaterialStatus(companyId = 'default') { return this.pmList<PmMaterialStatus>('material-status', companyId); }
    createMaterialStatus(data: Partial<PmMaterialStatus>) { return this.pmCreate<PmMaterialStatus>('material-status', data); }
    updateMaterialStatus(id: string, data: Partial<PmMaterialStatus>) { return this.pmUpdate<PmMaterialStatus>('material-status', id, data); }
    deleteMaterialStatus(id: string) { return this.pmDelete('material-status', id); }

    // Machine status ([id]/production)
    listMachineStatus(companyId = 'default') { return this.pmList<PmMachineStatus>('machine-status', companyId); }
    createMachineStatus(data: Partial<PmMachineStatus>) { return this.pmCreate<PmMachineStatus>('machine-status', data); }
    updateMachineStatus(id: string, data: Partial<PmMachineStatus>) { return this.pmUpdate<PmMachineStatus>('machine-status', id, data); }
    deleteMachineStatus(id: string) { return this.pmDelete('machine-status', id); }

    // Project BOM items ([id]/technical/bom)
    listBomItems(companyId = 'default') { return this.pmList<PmBomItem>('bom-items', companyId); }
    createBomItem(data: Partial<PmBomItem>) { return this.pmCreate<PmBomItem>('bom-items', data); }
    updateBomItem(id: string, data: Partial<PmBomItem>) { return this.pmUpdate<PmBomItem>('bom-items', id, data); }
    deleteBomItem(id: string) { return this.pmDelete('bom-items', id); }

    // Equipment catalog (installation-tracking-enhanced)
    listEquipmentCatalog(companyId = 'default') { return this.pmList<PmEquipmentCatalogItem>('equipment-catalog', companyId); }
    createEquipmentCatalogItem(data: Partial<PmEquipmentCatalogItem>) { return this.pmCreate<PmEquipmentCatalogItem>('equipment-catalog', data); }
    updateEquipmentCatalogItem(id: string, data: Partial<PmEquipmentCatalogItem>) { return this.pmUpdate<PmEquipmentCatalogItem>('equipment-catalog', id, data); }
    deleteEquipmentCatalogItem(id: string) { return this.pmDelete('equipment-catalog', id); }

    // Dispatch catalog (dispatch-planning-enhanced)
    listDispatchCatalog(companyId = 'default') { return this.pmList<PmDispatchCatalogItem>('dispatch-catalog', companyId); }
    createDispatchCatalogItem(data: Partial<PmDispatchCatalogItem>) { return this.pmCreate<PmDispatchCatalogItem>('dispatch-catalog', data); }
    updateDispatchCatalogItem(id: string, data: Partial<PmDispatchCatalogItem>) { return this.pmUpdate<PmDispatchCatalogItem>('dispatch-catalog', id, data); }
    deleteDispatchCatalogItem(id: string) { return this.pmDelete('dispatch-catalog', id); }

    // BOQ line templates (documents/upload/boq-enhanced)
    listBoqLineTemplates(companyId = 'default') { return this.pmList<PmBoqLineTemplate>('boq-line-templates', companyId); }
    createBoqLineTemplate(data: Partial<PmBoqLineTemplate>) { return this.pmCreate<PmBoqLineTemplate>('boq-line-templates', data); }
    updateBoqLineTemplate(id: string, data: Partial<PmBoqLineTemplate>) { return this.pmUpdate<PmBoqLineTemplate>('boq-line-templates', id, data); }
    deleteBoqLineTemplate(id: string) { return this.pmDelete('boq-line-templates', id); }

    // Project plans (projects/planning list page)
    listProjectPlans(companyId = 'default') { return this.pmList<PmProjectPlan>('project-plans', companyId); }
    createProjectPlan(data: Partial<PmProjectPlan>) { return this.pmCreate<PmProjectPlan>('project-plans', data); }
    updateProjectPlan(id: string, data: Partial<PmProjectPlan>) { return this.pmUpdate<PmProjectPlan>('project-plans', id, data); }
    deleteProjectPlan(id: string) { return this.pmDelete('project-plans', id); }

    // Commissioning activities (projects/commissioning list page)
    listCommissioning(companyId = 'default') { return this.pmList<PmCommissioningRecord>('commissioning', companyId); }

    // ---------------------------------------------------------------------
    // Top-level PROJECTS pages (b3-erp/frontend/src/app/projects/...).
    // These endpoints return BARE JSON arrays and require the x-company-id
    // tenant header. `projectsGet` is a projects-scoped fetch helper (kept
    // distinct from pmList to avoid clobbering concurrent PM-module edits).
    // ---------------------------------------------------------------------
    private async projectsGet<T>(path: string): Promise<T[]> {
        try {
            const companyId = process.env.NEXT_PUBLIC_COMPANY_ID || 'test';
            const res = await fetchWithAuth(`${API_BASE_URL}${path}`, {
                headers: { 'Content-Type': 'application/json', 'x-company-id': companyId },
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            return Array.isArray(data) ? (data as T[]) : [];
        } catch (error) {
            console.error(`Error fetching ${path}:`, error);
            throw error;
        }
    }

    // projects/resources & projects/resources/team -> /project-resources
    getProjectsResourcesList() { return this.projectsGet<any>('/project-resources'); }

    // projects/resources/utilization & calendar -> resource-utilization / -allocations
    getProjectsResourceUtilization() { return this.projectsGet<any>('/project-management/resource-utilization'); }
    getProjectsResourceAllocations() { return this.projectsGet<any>('/project-management/resource-allocations'); }

    // projects/planning/gantt -> schedule (+ tasks fallback)
    getProjectsSchedule() { return this.projectsGet<any>('/project-management/schedule'); }
    getProjectsTasks() { return this.projectsGet<any>('/project-tasks'); }

    // projects/tracking & tracking/metrics -> progress (+ project-plans)
    getProjectsProgress() { return this.projectsGet<any>('/project-management/progress'); }
    getProjectsProjectPlans() { return this.projectsGet<any>('/project-management/project-plans'); }
    getProjectsMilestones() { return this.projectsGet<any>('/project-milestones'); }

    // projects/tracking/status-reports -> reports
    getProjectsReports() { return this.projectsGet<any>('/project-management/reports'); }

    // ---------------------------------------------------------------------
    // PROJECT-MANAGEMENT (modules) page wiring. Some of these endpoints
    // return a { success, data } envelope (emergency-spares, ta-settlement,
    // project-closure/status) while others return bare arrays. pmModuleGet
    // normalizes both. Additive — distinct name to avoid clobbering
    // concurrent edits to projectsGet/pmList.
    // ---------------------------------------------------------------------
    private async pmModuleGet<T>(path: string): Promise<T[]> {
        try {
            const companyId = process.env.NEXT_PUBLIC_COMPANY_ID || 'test';
            const res = await fetchWithAuth(`${API_BASE_URL}${path}`, {
                headers: { 'Content-Type': 'application/json', 'x-company-id': companyId },
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (Array.isArray(data)) return data as T[];
            if (data && Array.isArray((data as any).data)) return (data as any).data as T[];
            return [];
        } catch (error) {
            console.error(`Error fetching ${path}:`, error);
            throw error;
        }
    }

    private async pmModuleGetObject<T>(path: string): Promise<T | null> {
        try {
            const companyId = process.env.NEXT_PUBLIC_COMPANY_ID || 'test';
            const res = await fetchWithAuth(`${API_BASE_URL}${path}`, {
                headers: { 'Content-Type': 'application/json', 'x-company-id': companyId },
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (data && !Array.isArray(data) && (data as any).data !== undefined && !Array.isArray((data as any).data)) {
                return (data as any).data as T;
            }
            return (data as T) ?? null;
        } catch (error) {
            console.error(`Error fetching ${path}:`, error);
            throw error;
        }
    }

    private async pmModulePost<T>(path: string, body: any): Promise<T | null> {
        try {
            const companyId = process.env.NEXT_PUBLIC_COMPANY_ID || 'test';
            const res = await fetchWithAuth(`${API_BASE_URL}${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-company-id': companyId },
                body: JSON.stringify(body),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            return (data && (data as any).data !== undefined && !Array.isArray((data as any).data))
                ? ((data as any).data as T)
                : (data as T);
        } catch (error) {
            console.error(`Error posting ${path}:`, error);
            throw error;
        }
    }

    // Goods receipt (GRN) — [id]/procurement/receipt
    createGoodsReceipt(data: { purchaseOrderId: string; receivedBy: string; deliveryNoteRef: string }) {
        return this.pmModulePost<any>('/api/procurement/grn', data);
    }

    /**
     * Received line-items for a project's GRN entry, derived from the project's
     * latest BOM (header + details + item) on the NestJS side. Empty-safe.
     */
    async getGrnItems(projectId: string): Promise<Array<{
        id: string;
        itemId: string;
        description: string;
        orderedQty: number;
        receivedQty: number;
        unit: string;
    }>> {
        return this.pmModuleGet(`/api/procurement/grn-items/${projectId}`);
    }

    /**
     * Shortfall line-items for a project's Purchase Requisition, derived from the
     * latest BOM compared against on-hand item stock on the NestJS side. Empty-safe.
     */
    async getPrShortfallItems(projectId: string): Promise<Array<{
        id: string;
        itemId: string;
        name: string;
        category: string;
        shortfallQty: number;
        orderQty: number;
        unit: string;
        preferredVendor: string;
    }>> {
        return this.pmModuleGet(`/api/procurement/pr-shortfall-items/${projectId}`);
    }

    // ---------------------------------------------------------------------
    // PROJECT-SCOPED PROCUREMENT + PRODUCTION writes (NestJS).
    // Backs the (modules)/project-management/procurement/* and production/*
    // shop-flow pages. Endpoints (b3-erp/backend, prefixed api/v1):
    //   POST  /api/procurement/reserve/:projectId/:bomHeaderId
    //   POST  /api/procurement/pr        { projectId, bomHeaderId, requestedBy }
    //   POST  /api/procurement/grn       { purchaseOrderId, receivedBy, deliveryNoteRef }
    //   PATCH /api/procurement/grn/:id/qc { passed, notes }
    //   POST  /api/production/log        (ProductionLog partial)
    //   POST  /api/production/trial/:projectId  { inspectedBy }
    //   PATCH /api/production/trial/:id  { result, notes }
    // ---------------------------------------------------------------------

    /** Reserve on-hand stock against a project BOM. */
    reserveProjectStock(projectId: string, bomHeaderId: string): Promise<any> {
        return this.pmModulePost<any>(`/api/procurement/reserve/${projectId}/${bomHeaderId}`, {});
    }

    /** Generate a Purchase Requisition from a released project BOM. */
    createProcurementPR(data: { projectId: string; bomHeaderId: string; requestedBy: string }): Promise<any> {
        return this.pmModulePost<any>('/api/procurement/pr', data);
    }

    /** Record a GRN quality-check result (pass/fail + notes). */
    updateGrnQc(grnId: string, data: { passed: boolean; notes: string }): Promise<any> {
        return this.pmModulePatch<any>(`/api/procurement/grn/${grnId}/qc`, data);
    }

    /** Log a shop-floor production operation (laser/bending/welding/etc.). */
    logProductionOperation(data: {
        projectId: string;
        operationType: 'laser' | 'bending' | 'etching' | 'welding' | 'powder_coating' | 'assembly';
        machineId?: string;
        operatorId?: string;
        startTime?: string;
        endTime?: string;
        yieldCount?: number;
        rejectCount?: number;
        idleReason?: string;
    }): Promise<any> {
        return this.pmModulePost<any>('/api/production/log', data);
    }

    /** Create a trial-wall / trial-assembly inspection report for a project. */
    createProductionTrial(projectId: string, inspectedBy: string): Promise<any> {
        return this.pmModulePost<any>(`/api/production/trial/${projectId}`, { inspectedBy });
    }

    /** Record the outcome of a trial report (result + notes). */
    updateProductionTrial(id: string, data: { result: string; notes: string }): Promise<any> {
        return this.pmModulePatch<any>(`/api/production/trial/${id}`, data);
    }

    // (modules)/project-management page wiring — list endpoints
    getEmergencySpares() { return this.pmModuleGet<any>('/api/project-management/emergency-spares'); }
    getTaSettlementClaims() { return this.pmModuleGet<any>('/api/project-management/ta-settlement/claims'); }
    getPmQualityInspections() { return this.pmModuleGet<any>('/project-management/quality-inspection'); }
    getPmResourceAllocations() { return this.pmModuleGet<any>('/project-management/resource-allocations'); }
    getPmResourceUtilization() { return this.pmModuleGet<any>('/project-management/resource-utilization'); }
    getPmReports() { return this.pmModuleGet<any>('/project-management/reports'); }
    getPmSiteSurveys() { return this.pmModuleGet<any>('/project-management/site-survey'); }
    getPmInstallationTracking() { return this.pmModuleGet<any>('/project-management/installation-tracking'); }
    getPmProgress() { return this.pmModuleGet<any>('/project-management/progress'); }
    getPmProjectPlansRaw() { return this.pmModuleGet<any>('/project-management/project-plans'); }
    getPmDeliverablesRaw() { return this.pmModuleGet<any>('/project-management/deliverables'); }
    getPmBomItems() { return this.pmModuleGet<any>('/project-management/bom-items'); }

    // Reference-data list endpoints for form-wizard dropdowns (additive)
    getPmMachineStatusRaw() { return this.pmModuleGet<any>('/project-management/machine-status'); }
    getPmEquipmentCatalogRaw() { return this.pmModuleGet<any>('/project-management/equipment-catalog'); }
    getHrEmployeesRaw() { return this.pmModuleGet<any>('/hr/employees'); }
    getProcurementVendorsRaw() { return this.pmModuleGet<any>('/procurement/vendors'); }
    getCpqProductsRaw() { return this.pmModuleGet<any>('/cpq/products'); }

    // (modules)/project-management page wiring — project-scoped (UUID) endpoints
    getProcurementPr(projectId: string) { return this.pmModuleGet<any>(`/api/procurement/pr/${projectId}`); }
    getProductionNesting(projectId: string) { return this.pmModuleGet<any>(`/api/production/nesting/${projectId}`); }
    getInstallationReadiness(projectId: string) { return this.pmModuleGet<any>(`/api/logistics-installation/readiness/${projectId}`); }
    getInstallationTasks(projectId: string) { return this.pmModuleGet<any>(`/api/logistics-installation/tasks/${projectId}`); }
    // Site readiness + field installation writes (logistics-installation).
    // Uses apiClient so the server's validation message reaches the user.
    async addInstallationReadinessCheck(projectId: string, data: { item: string; notes?: string }): Promise<any> {
        return (await apiClient.post<any>(`/api/logistics-installation/readiness/${projectId}`, data)).data;
    }
    async updateInstallationReadiness(id: string, data: { status?: 'ready' | 'not_ready' | 'waiting'; notes?: string; photos?: string[] }): Promise<any> {
        return (await apiClient.patch<any>(`/api/logistics-installation/readiness/${id}`, data)).data;
    }
    async confirmSiteAttendance(projectId: string, data: { manpowerCount?: number; notes?: string }): Promise<any> {
        return (await apiClient.post<any>(`/api/logistics-installation/confirm-attendance/${projectId}`, data)).data;
    }
    async addInstallationTask(projectId: string, data: { taskName: string; installerId?: string }): Promise<any> {
        return (await apiClient.post<any>(`/api/logistics-installation/tasks/${projectId}`, data)).data;
    }
    async updateInstallationTask(
        id: string,
        data: { progress?: number; status?: 'todo' | 'in_progress' | 'done' | 'blocked'; completionPhotos?: string[]; snagNotes?: string },
    ): Promise<any> {
        return (await apiClient.patch<any>(`/api/logistics-installation/task/${id}`, data)).data;
    }
    async completeInstallationSite(projectId: string, data: { notes?: string } = {}): Promise<any> {
        return (await apiClient.post<any>(`/api/logistics-installation/complete-site/${projectId}`, data)).data;
    }
    getDesignVerificationSurveys(projectId: string) { return this.pmModuleGet<any>(`/api/design-verification/surveys/${projectId}`); }
    getProjectClosureStatus(projectId: string) { return this.pmModuleGetObject<any>(`/api/project-closure/status/${projectId}`); }

    // --- Schedule / critical-path / phase rollups (NestJS, empty-safe) ---
    // Backs critical-path, phase-progress, workflow and phase-2 pages.
    async getPmScheduleTasks(): Promise<any[]> {
        try {
            return await this.pmModuleGet<any>('/project-management/schedule');
        } catch {
            return [];
        }
    }

    async getPmPhases(): Promise<any[]> {
        try {
            return await this.pmModuleGet<any>('/project-management/schedule/phases');
        } catch {
            return [];
        }
    }

    // Resource allocations — read-safe wrapper for the resource-conflicts page.
    async getPmResourceAllocationsSafe(): Promise<any[]> {
        try {
            return await this.pmModuleGet<any>('/project-management/resource-allocations');
        } catch {
            return [];
        }
    }

    // ---------------------------------------------------------------------
    // INSTALLATION WORKFLOW writes (NestJS logistics-installation + closure).
    // Backs the (modules)/installation/* step-completion pages. Each step
    // records a project-scoped DailyInstallReport so progress is persisted.
    // Endpoints (b3-erp/backend):
    //   POST  /api/logistics-installation/daily-report
    //   POST  /api/logistics-installation/dispatch
    //   GET   /api/logistics-installation/daily-reports/:projectId
    //   POST  /api/project-closure/initiate/:projectId
    //   PATCH /api/project-closure/sign/:id
    // ---------------------------------------------------------------------
    private async pmModulePatch<T>(path: string, body: any): Promise<T | null> {
        try {
            const companyId = process.env.NEXT_PUBLIC_COMPANY_ID || 'test';
            const res = await fetchWithAuth(`${API_BASE_URL}${path}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'x-company-id': companyId },
                body: JSON.stringify(body),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            return (data && (data as any).data !== undefined && !Array.isArray((data as any).data))
                ? ((data as any).data as T)
                : (data as T);
        } catch (error) {
            console.error(`Error patching ${path}:`, error);
            throw error;
        }
    }

    private async pmModulePut<T>(path: string, body: any): Promise<T | null> {
        try {
            const companyId = process.env.NEXT_PUBLIC_COMPANY_ID || 'test';
            const res = await fetchWithAuth(`${API_BASE_URL}${path}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-company-id': companyId },
                body: JSON.stringify(body),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            return (data && (data as any).data !== undefined && !Array.isArray((data as any).data))
                ? ((data as any).data as T)
                : (data as T);
        } catch (error) {
            console.error(`Error putting ${path}:`, error);
            throw error;
        }
    }

    private async pmModuleDelete<T>(path: string): Promise<T | null> {
        try {
            const companyId = process.env.NEXT_PUBLIC_COMPANY_ID || 'test';
            const res = await fetchWithAuth(`${API_BASE_URL}${path}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', 'x-company-id': companyId },
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const text = await res.text();
            return text ? (JSON.parse(text) as T) : null;
        } catch (error) {
            console.error(`Error deleting ${path}:`, error);
            throw error;
        }
    }

    /** Fetch the daily install progress reports for a project (empty-safe). */
    async getInstallDailyReports(projectId: string): Promise<any[]> {
        try {
            return await this.pmModuleGet<any>(`/api/logistics-installation/daily-reports/${projectId}`);
        } catch {
            return [];
        }
    }

    /** Fetch tools deployed to a project site (empty-safe). */
    async getDeployedTools(projectId: string): Promise<any[]> {
        try {
            return await this.pmModuleGet<any>(`/project-management/tools/project/${projectId}`);
        } catch {
            return [];
        }
    }

    /**
     * Record an installation step as complete against a project by creating a
     * DailyInstallReport. Used by the installation/* checklist pages.
     */
    createInstallDailyReport(data: {
        projectId: string;
        workDone?: string;
        overallProgress?: number;
        plannedForTomorrow?: string;
        issuesEncountered?: string;
        isSiteCleaned?: boolean;
        manpowerCount?: number;
        progressPhotos?: string[];
        cleaningPhotos?: string[];
        isClientNotified?: boolean;
    }): Promise<any> {
        return this.pmModulePost<any>('/api/logistics-installation/daily-report', data);
    }

    /** Create a site dispatch record (tools/materials to site). */
    createInstallDispatch(data: { projectId: string; [key: string]: any }): Promise<any> {
        return this.pmModulePost<any>('/api/logistics-installation/dispatch', data);
    }

    /** Dispatch the installation kit to site (vehicle + driver). Surfaces the readiness gate message. */
    async dispatchInstallTools(data: {
        projectId: string;
        vehicleNo: string;
        driverName: string;
        driverPhone?: string;
    }): Promise<any> {
        return (await apiClient.post<any>('/api/logistics-installation/dispatch', {
            ...data,
            status: 'dispatched',
            dispatchedAt: new Date().toISOString(),
        })).data;
    }

    /** Issue a single tool to a project site (tool-management). */
    issueInstallTool(data: { toolId: string; projectId: string; condition: string; issuedBy?: string }): Promise<any> {
        return this.pmModulePost<any>('/project-management/tools/issue', data);
    }

    /** Initiate project handover / closure and get a handover certificate.
     *  Optionally persists an internal closure rating + feedback. */
    initiateProjectClosure(projectId: string, feedback?: { rating?: number; feedback?: string }): Promise<any> {
        return this.pmModulePost<any>(`/api/project-closure/initiate/${projectId}`, feedback ?? {});
    }

    /** Latest handover certificate for a project, or null when none was raised. */
    async getHandoverCertificate(projectId: string): Promise<any | null> {
        try {
            return (await apiClient.get<any>(`/api/project-closure/certificate/${projectId}`)).data ?? null;
        } catch {
            return null; // empty body when no certificate exists
        }
    }

    /** Raise (or fetch the already raised) handover certificate; the server explains a blocked gate. */
    async raiseHandoverCertificate(projectId: string): Promise<any> {
        return (await apiClient.post<any>(`/api/project-closure/initiate/${projectId}`, {})).data;
    }

    /** Record the client's sign-off on the handover certificate. */
    async signHandoverCertificate(id: string, data: { signatory: string; title: string }): Promise<any> {
        return (await apiClient.patch<any>(`/api/project-closure/sign/${id}`, data)).data;
    }

    /** Close a project whose handover the client signed: stores the rating and marks it completed. */
    async closeInstalledProject(projectId: string, data: { rating?: number; feedback?: string }): Promise<any> {
        return (await apiClient.post<any>(`/api/project-closure/close/${projectId}`, data)).data;
    }

    /** Sign an existing handover certificate. */
    signProjectClosure(id: string, data: { signatory: string; title: string }): Promise<any> {
        return this.pmModulePatch<any>(`/api/project-closure/sign/${id}`, data);
    }

    // ---------------------------------------------------------------------
    // INSTALLATION — team assignment, handover checklist, and read-only
    // progress/management aggregates (NestJS logistics-installation).
    // Backs the (modules)/installation/{team-assignment,handover,progress,
    // management} pages.
    // ---------------------------------------------------------------------

    /** Fetch the active installation crew for a project (empty-safe). */
    async getInstallationTeam(projectId: string): Promise<any[]> {
        try {
            return await this.pmModuleGet<any>(`/api/logistics-installation/team/${projectId}`);
        } catch {
            return [];
        }
    }

    /** Assign (replace) the installation crew for a project. */
    assignInstallationTeam(
        projectId: string,
        data: {
            members: Array<{ installerId?: string; installerName: string; role?: string; skills?: string[] }>;
            assignedBy?: string;
        },
    ): Promise<any> {
        return this.pmModulePost<any>(`/api/logistics-installation/assign-team/${projectId}`, data);
    }

    /** Fetch the 8-step handover checklist for a project (seeds on first read). */
    async getHandoverChecklist(projectId: string): Promise<any[]> {
        try {
            return await this.pmModuleGet<any>(`/api/logistics-installation/handover-checklist/${projectId}`);
        } catch {
            return [];
        }
    }

    /** Update a single handover-checklist step's status and/or notes. */
    updateHandoverStep(id: string, data: { status?: string; notes?: string }): Promise<any> {
        return this.pmModulePatch<any>(`/api/logistics-installation/handover-checklist/step/${id}`, data);
    }

    // ---------------------------------------------------------------------
    // Per-check Installation Checklist subsystem (NestJS).
    // Backs the six (modules)/installation/* checklist pages. Every per-item
    // result (status, deviation, notes) is now persisted server-side instead
    // of living only in React state. Mirrors the handover-checklist transport.
    //   GET   /api/installation/checklists?projectId=&type=  (seeds on first read)
    //   PATCH /api/installation/checklists/items/:id
    //   POST  /api/installation/checklists/complete
    // ---------------------------------------------------------------------

    /** Fetch (seed-on-first-read) the persisted checklist for a project + type. */
    async getInstallationChecklist(
        projectId: string,
        type: string,
    ): Promise<Array<{
        id: string;
        projectId: string;
        checklistType: string;
        itemKey: string;
        label: string;
        category?: string | null;
        subLabel?: string | null;
        status: string;
        deviation?: number | null;
        notes?: string | null;
        sortOrder: number;
    }>> {
        try {
            return await this.pmModuleGet<any>(
                `/api/installation/checklists?projectId=${encodeURIComponent(projectId)}&type=${encodeURIComponent(type)}`,
            );
        } catch {
            return [];
        }
    }

    /** Persist a single installation checklist item's status/deviation/notes. */
    updateInstallationChecklistItem(
        id: string,
        payload: { status?: string; deviation?: number | null; notes?: string | null },
    ): Promise<any> {
        return this.pmModulePatch<any>(`/api/installation/checklists/items/${id}`, payload);
    }

    /** Mark an installation checklist complete (returns full persisted state). */
    completeInstallationChecklist(projectId: string, type: string): Promise<any> {
        return this.pmModulePost<any>(`/api/installation/checklists/complete`, { projectId, type });
    }

    /** Read-only installation progress summary for a project. */
    getInstallationProgressSummary(projectId: string): Promise<any | null> {
        return this.pmModuleGetObject<any>(`/api/logistics-installation/progress-summary/${projectId}`);
    }

    /** Read-only installation management summary for a project. */
    getInstallationManagementSummary(projectId: string): Promise<any | null> {
        return this.pmModuleGetObject<any>(`/api/logistics-installation/management-summary/${projectId}`);
    }

    // ---------------------------------------------------------------------
    // Single-record fetch/update for detail (view/edit) pages.
    // Mirrors the pmList/pmUpdate style: GET/PUT
    // /project-management/<feature>/:id on the NestJS domain backend.
    // ---------------------------------------------------------------------
    private async pmGet<T>(feature: string, id: string): Promise<T | null> {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/project-management/${feature}/${encodeURIComponent(id)}`);
            if (!res.ok) throw new Error(`GET ${feature}/${id} failed: ${res.status}`);
            const data = await res.json();
            return data && typeof data === 'object' ? (data as T) : null;
        } catch (error) {
            console.error(`Error fetching ${feature}/${id}:`, error);
            throw error;
        }
    }

    // Project plans — single record
    getProjectPlan(id: string) { return this.pmGet<PmProjectPlan>('project-plans', id); }

    // Commissioning — single record + update
    getCommissioning(id: string) { return this.pmGet<PmCommissioningRecord>('commissioning', id); }
    updateCommissioning(id: string, data: Partial<PmCommissioningRecord>) { return this.pmUpdate<PmCommissioningRecord>('commissioning', id, data); }

    // Deliverables — single record
    getDeliverable(id: string) { return this.pmGet<PmDeliverable>('deliverables', id); }
}

export const projectManagementService = new ProjectManagementService();
