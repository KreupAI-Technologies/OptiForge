// After Sales Management Service - Frontend
// Comprehensive service for After Sales Service module

// Base URL for the NestJS domain backend (b3-erp domain services).
const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function apiRequest<T>(endpoint: string): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

// ========================================
// ENUMS
// ========================================

export enum ServiceRequestStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  PENDING_PARTS = 'pending_parts',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum ServiceRequestPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ContractStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
  RENEWED = 'renewed',
}

export enum WarrantyStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  VOID = 'void',
  TRANSFERRED = 'transferred',
}

export enum ClaimStatus {
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  INVESTIGATING = 'investigating',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export enum InstallationStatus {
  PENDING = 'pending',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  RESCHEDULED = 'rescheduled',
}

export enum FieldJobStatus {
  CREATED = 'created',
  DISPATCHED = 'dispatched',
  EN_ROUTE = 'en_route',
  ON_SITE = 'on_site',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum TechnicianStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ON_LEAVE = 'on_leave',
  TERMINATED = 'terminated',
}

export enum ComplaintStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  PENDING_ACTION = 'pending_action',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
  ESCALATED = 'escalated',
}

// ========================================
// INTERFACES
// ========================================

export interface ServiceType {
  id: string;
  serviceTypeCode: string;
  serviceTypeName: string;
  category: string;
  description?: string;
  slaResponseHours?: number;
  slaResolutionHours?: number;
  defaultPriority: string;
  skillsRequired: string[];
  estimatedDuration?: number;
  baseCharge?: number;
  laborRate?: number;
  isActive: boolean;
}

export interface WarrantyType {
  id: string;
  warrantyTypeCode: string;
  warrantyTypeName: string;
  description?: string;
  durationMonths: number;
  coverageType: string;
  maxClaimsAllowed?: number;
  maxClaimAmount?: number;
  transferable: boolean;
  extendable: boolean;
  isActive: boolean;
}

export interface EquipmentRegistry {
  id: string;
  equipmentCode: string;
  serialNumber: string;
  productId?: string;
  productCode?: string;
  productName: string;
  category?: string;
  model?: string;
  manufacturer?: string;
  customerId?: string;
  customerName: string;
  installationAddress?: string;
  city?: string;
  state?: string;
  purchaseDate?: Date;
  installationDate?: Date;
  warrantyStartDate?: Date;
  warrantyEndDate?: Date;
  warrantyStatus: string;
  contractId?: string;
  contractNumber?: string;
  status: string;
  isActive: boolean;
}

export interface ServiceRequest {
  id: string;
  requestCode: string;
  requestNumber: string;
  requestDate: Date;
  requestType: string;
  customerId?: string;
  customerName: string;
  customerContact?: string;
  customerPhone?: string;
  equipmentId?: string;
  serialNumber?: string;
  productName?: string;
  issueCategory?: string;
  issueDescription: string;
  priority: ServiceRequestPriority;
  slaResponseDue?: Date;
  slaResolutionDue?: Date;
  slaBreached: boolean;
  assignedTechnicianId?: string;
  assignedTechnician?: string;
  diagnosisNotes?: string;
  resolution?: string;
  scheduledDate?: Date;
  completedAt?: Date;
  status: ServiceRequestStatus;
  customerRating?: number;
  source?: string;
  isActive: boolean;
}

export interface SLAConfiguration {
  id: string;
  slaCode: string;
  slaName: string;
  description?: string;
  priority?: string;
  serviceType?: string;
  responseTimeHours: number;
  resolutionTimeHours: number;
  escalationRules?: any;
  penaltyEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
}

export interface ServiceContract {
  id: string;
  contractCode: string;
  contractNumber: string;
  contractType: string;
  customerId?: string;
  customerName: string;
  startDate: Date;
  endDate: Date;
  durationMonths: number;
  coverageType: string;
  visitsIncluded?: number;
  visitsUsed: number;
  contractValue: number;
  totalAmount: number;
  paymentTerms?: string;
  status: ContractStatus;
  autoRenewal: boolean;
  isActive: boolean;
}

export interface ContractRenewal {
  id: string;
  renewalCode: string;
  contractId: string;
  renewalNumber: number;
  previousEndDate?: Date;
  newStartDate: Date;
  newEndDate: Date;
  newValue: number;
  priceIncrease?: number;
  status: string;
  isActive: boolean;
}

export interface WarrantyRegistration {
  id: string;
  warrantyCode: string;
  warrantyNumber: string;
  equipmentId?: string;
  serialNumber: string;
  productId?: string;
  productName: string;
  customerId?: string;
  customerName: string;
  purchaseDate: Date;
  warrantyTypeId?: string;
  warrantyTypeName?: string;
  warrantyStartDate: Date;
  warrantyEndDate: Date;
  durationMonths: number;
  coverageType: string;
  claimsUsed: number;
  status: WarrantyStatus;
  isActive: boolean;
}

export interface WarrantyClaim {
  id: string;
  claimCode: string;
  claimNumber: string;
  claimDate: Date;
  warrantyId: string;
  warrantyNumber?: string;
  serialNumber?: string;
  productName?: string;
  customerId?: string;
  customerName: string;
  issueDescription: string;
  defectType?: string;
  resolutionType?: string;
  resolution?: string;
  totalClaimValue?: number;
  status: ClaimStatus;
  rejectionReason?: string;
  isActive: boolean;
}

export interface Installation {
  id: string;
  installationCode: string;
  installationNumber: string;
  salesOrderId?: string;
  salesOrderNumber?: string;
  customerId?: string;
  customerName: string;
  installationAddress: string;
  city?: string;
  state?: string;
  equipmentItems: any;
  totalItems: number;
  requestedDate?: Date;
  scheduledDate?: Date;
  assignedTeam?: string;
  leadTechnician?: string;
  actualStartDate?: Date;
  actualEndDate?: Date;
  status: InstallationStatus;
  completionPercentage: number;
  isActive: boolean;
}

export interface FieldServiceJob {
  id: string;
  jobCode: string;
  jobNumber: string;
  jobType: string;
  serviceRequestId?: string;
  customerId?: string;
  customerName: string;
  serviceAddress: string;
  city?: string;
  state?: string;
  equipmentId?: string;
  serialNumber?: string;
  productName?: string;
  technicianId?: string;
  technicianName?: string;
  scheduledDate: Date;
  scheduledTimeSlot?: string;
  estimatedDuration?: number;
  priority: string;
  actualStartTime?: Date;
  actualEndTime?: Date;
  workPerformed?: string;
  partsCost?: number;
  laborCost?: number;
  totalCost?: number;
  status: FieldJobStatus;
  customerRating?: number;
  isBillable: boolean;
  isActive: boolean;
}

export interface Technician {
  id: string;
  technicianCode: string;
  technicianName: string;
  employeeId?: string;
  email?: string;
  phone: string;
  skills: string[];
  certifications: string[];
  productExpertise: string[];
  experienceYears?: number;
  baseLocation?: string;
  serviceAreas: string[];
  isAvailable: boolean;
  availabilityStatus: string;
  totalJobsCompleted: number;
  averageRating?: number;
  firstTimeFixRate?: number;
  status: TechnicianStatus;
  isActive: boolean;
}

export interface ServiceSparePart {
  id: string;
  partCode: string;
  partNumber: string;
  partName: string;
  description?: string;
  category?: string;
  unitPrice: number;
  costPrice?: number;
  stockQuantity: number;
  availableQuantity: number;
  reorderLevel?: number;
  unit: string;
  preferredVendor?: string;
  isCritical: boolean;
  isActive: boolean;
}

export interface PartsRequisition {
  id: string;
  requisitionCode: string;
  requisitionNumber: string;
  requisitionDate: Date;
  serviceRequestId?: string;
  fieldJobId?: string;
  technicianId?: string;
  technicianName?: string;
  requestType: string;
  priority: string;
  items: any;
  totalItems: number;
  estimatedValue?: number;
  status: string;
  isActive: boolean;
}

export interface ServiceInvoice {
  id: string;
  invoiceCode: string;
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate?: Date;
  invoiceType: string;
  customerId?: string;
  customerName: string;
  serviceRequestId?: string;
  fieldJobId?: string;
  contractId?: string;
  laborCharges?: number;
  partsCharges?: number;
  subtotal: number;
  totalTax?: number;
  totalAmount: number;
  grandTotal: number;
  amountPaid?: number;
  balanceDue?: number;
  paymentStatus: string;
  status: string;
  isActive: boolean;
}

export interface KnowledgeArticle {
  id: string;
  articleCode: string;
  title: string;
  slug?: string;
  category: string;
  subCategory?: string;
  summary?: string;
  content: string;
  tags: string[];
  keywords: string[];
  productCategories: string[];
  visibleToCustomers: boolean;
  visibleToTechnicians: boolean;
  viewCount: number;
  helpfulCount: number;
  status: string;
  isActive: boolean;
}

export interface TroubleshootingGuide {
  id: string;
  guideCode: string;
  title: string;
  problemDescription: string;
  symptoms: string[];
  errorCodes: string[];
  productCategories: string[];
  diagnosticSteps: any;
  solutionSteps: any;
  toolsRequired: string[];
  estimatedTime?: number;
  skillLevel?: string;
  usageCount: number;
  status: string;
  isActive: boolean;
}

export interface FeedbackSurvey {
  id: string;
  surveyCode: string;
  surveyName: string;
  description?: string;
  surveyType: string;
  questions: any;
  triggerEvent?: string;
  autoSend: boolean;
  totalSent: number;
  totalResponses: number;
  responseRate?: number;
  status: string;
  isActive: boolean;
}

export interface ServiceRating {
  id: string;
  ratingCode: string;
  ratingDate: Date;
  serviceRequestId?: string;
  fieldJobId?: string;
  customerId?: string;
  customerName?: string;
  technicianId?: string;
  technicianName?: string;
  overallRating: number;
  npsScore?: number;
  npsCategory?: string;
  feedback?: string;
  wouldRecommend?: boolean;
  status: string;
  isActive: boolean;
}

export interface CustomerComplaint {
  id: string;
  complaintCode: string;
  complaintNumber: string;
  complaintDate: Date;
  customerId?: string;
  customerName: string;
  serviceRequestId?: string;
  technicianId?: string;
  category: string;
  subject: string;
  description: string;
  priority: string;
  severity?: string;
  assignedTo?: string;
  resolution?: string;
  resolutionDate?: Date;
  status: ComplaintStatus;
  slaBreached: boolean;
  customerSatisfied?: boolean;
  isActive: boolean;
}

export interface DashboardStats {
  serviceRequests: {
    total: number;
    open: number;
    inProgress: number;
    resolvedThisMonth: number;
  };
  contracts: {
    active: number;
    expiringSoon: number;
  };
  warranties: {
    active: number;
    pendingClaims: number;
  };
  complaints: {
    open: number;
  };
  technicians: {
    available: number;
  };
}

export interface KnowledgeFaq {
  id: string;
  question: string;
  answer: string;
  category: string;
  helpful: number;
  unhelpful: number;
  views: number;
  featured: boolean;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface KnowledgeManual {
  id: string;
  title: string;
  productModel: string;
  description: string;
  category: string;
  author: string;
  datePublished: string;
  fileSize: string;
  format: string;
  downloads: number;
  rating: number;
  views: number;
  language: string;
  pages: number;
  versions: number;
  featured: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ServicePayment {
  id: string;
  paymentNumber?: string;
  invoiceNumber?: string;
  invoiceId?: string;
  customerId?: string;
  customerName?: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  paymentReference?: string;
  notes?: string;
  status?: string;
}

// ========================================
// SERVICE CLASS
// ========================================

export class AfterSalesManagementService {
  // Service Types
  static async getServiceTypes(): Promise<ServiceType[]> {
    // API call
    return [];
  }

  static async getServiceType(id: string): Promise<ServiceType | null> {
    return null;
  }

  static async createServiceType(data: Partial<ServiceType>): Promise<ServiceType> {
    return {} as ServiceType;
  }

  // Warranty Types
  static async getWarrantyTypes(): Promise<WarrantyType[]> {
    return [];
  }

  // Equipment Registry
  static async getEquipmentRegistry(): Promise<EquipmentRegistry[]> {
    return [];
  }

  static async getEquipment(id: string): Promise<EquipmentRegistry | null> {
    return null;
  }

  // Service Requests
  static async getServiceRequests(filters?: any): Promise<ServiceRequest[]> {
    return [];
  }

  static async getServiceRequest(id: string): Promise<ServiceRequest | null> {
    return null;
  }

  static async createServiceRequest(
    data: Partial<ServiceRequest>
  ): Promise<ServiceRequest> {
    return {} as ServiceRequest;
  }

  static async updateServiceRequest(
    id: string,
    data: Partial<ServiceRequest>
  ): Promise<ServiceRequest | null> {
    return null;
  }

  static async getOpenServiceRequests(): Promise<ServiceRequest[]> {
    return this.getServiceRequests({ status: ServiceRequestStatus.OPEN });
  }

  // SLA Configuration
  static async getSLAConfigurations(): Promise<SLAConfiguration[]> {
    return [];
  }

  // Service Contracts
  static async getServiceContracts(filters?: any): Promise<ServiceContract[]> {
    return [];
  }

  static async getServiceContract(id: string): Promise<ServiceContract | null> {
    return null;
  }

  static async createServiceContract(
    data: Partial<ServiceContract>
  ): Promise<ServiceContract> {
    return {} as ServiceContract;
  }

  static async getActiveContracts(): Promise<ServiceContract[]> {
    return this.getServiceContracts({ status: ContractStatus.ACTIVE });
  }

  static async getExpiringContracts(daysAhead: number = 30): Promise<ServiceContract[]> {
    return [];
  }

  // Contract Renewals
  static async getContractRenewals(contractId?: string): Promise<ContractRenewal[]> {
    return [];
  }

  // Warranty Registrations
  static async getWarrantyRegistrations(filters?: any): Promise<WarrantyRegistration[]> {
    return [];
  }

  static async getWarrantyRegistration(id: string): Promise<WarrantyRegistration | null> {
    return null;
  }

  static async createWarrantyRegistration(
    data: Partial<WarrantyRegistration>
  ): Promise<WarrantyRegistration> {
    return {} as WarrantyRegistration;
  }

  static async getActiveWarranties(): Promise<WarrantyRegistration[]> {
    return this.getWarrantyRegistrations({ status: WarrantyStatus.ACTIVE });
  }

  // Warranty Claims
  static async getWarrantyClaims(filters?: any): Promise<WarrantyClaim[]> {
    return [];
  }

  static async getWarrantyClaim(id: string): Promise<WarrantyClaim | null> {
    return null;
  }

  static async createWarrantyClaim(data: Partial<WarrantyClaim>): Promise<WarrantyClaim> {
    return {} as WarrantyClaim;
  }

  static async getPendingClaimApprovals(): Promise<WarrantyClaim[]> {
    return this.getWarrantyClaims({ status: ClaimStatus.SUBMITTED });
  }

  // Installations
  static async getInstallations(filters?: any): Promise<Installation[]> {
    return [];
  }

  static async getInstallation(id: string): Promise<Installation | null> {
    return null;
  }

  static async createInstallation(data: Partial<Installation>): Promise<Installation> {
    return {} as Installation;
  }

  static async getPendingInstallations(): Promise<Installation[]> {
    return [];
  }

  // Field Service Jobs
  static async getFieldServiceJobs(filters?: any): Promise<FieldServiceJob[]> {
    return [];
  }

  static async getFieldServiceJob(id: string): Promise<FieldServiceJob | null> {
    return null;
  }

  static async createFieldServiceJob(data: Partial<FieldServiceJob>): Promise<FieldServiceJob> {
    return {} as FieldServiceJob;
  }

  static async getDispatchBoard(date: Date): Promise<any> {
    return {};
  }

  // Technicians
  static async getTechnicians(filters?: any): Promise<Technician[]> {
    return [];
  }

  static async getTechnician(id: string): Promise<Technician | null> {
    return null;
  }

  static async createTechnician(data: Partial<Technician>): Promise<Technician> {
    return {} as Technician;
  }

  static async getAvailableTechnicians(): Promise<Technician[]> {
    return [];
  }

  // Spare Parts
  static async getSpareParts(filters?: any): Promise<ServiceSparePart[]> {
    return [];
  }

  static async getSparePart(id: string): Promise<ServiceSparePart | null> {
    return null;
  }

  static async createSparePart(data: Partial<ServiceSparePart>): Promise<ServiceSparePart> {
    return {} as ServiceSparePart;
  }

  static async getLowStockParts(): Promise<ServiceSparePart[]> {
    return [];
  }

  // Parts Requisitions
  static async getPartsRequisitions(filters?: any): Promise<PartsRequisition[]> {
    return [];
  }

  static async createPartsRequisition(
    data: Partial<PartsRequisition>
  ): Promise<PartsRequisition> {
    return {} as PartsRequisition;
  }

  // Service Invoices
  static async getServiceInvoices(filters?: any): Promise<ServiceInvoice[]> {
    return [];
  }

  static async getPendingInvoices(): Promise<ServiceInvoice[]> {
    const invoices = await this.getServiceInvoices();
    return invoices.filter(
      (i) => i.paymentStatus === 'pending' || i.paymentStatus === 'partial'
    );
  }

  // Knowledge Base
  static async getKnowledgeArticles(filters?: any): Promise<KnowledgeArticle[]> {
    return [];
  }

  static async getKnowledgeArticle(id: string): Promise<KnowledgeArticle | null> {
    return null;
  }

  static async searchKnowledgeArticles(searchTerm: string): Promise<KnowledgeArticle[]> {
    return [];
  }

  // Troubleshooting Guides
  static async getTroubleshootingGuides(filters?: any): Promise<TroubleshootingGuide[]> {
    return [];
  }

  // Feedback & Ratings
  static async getFeedbackSurveys(): Promise<FeedbackSurvey[]> {
    return [];
  }

  static async getServiceRatings(filters?: any): Promise<ServiceRating[]> {
    return [];
  }

  static async createServiceRating(data: Partial<ServiceRating>): Promise<ServiceRating> {
    return {} as ServiceRating;
  }

  // Complaints
  static async getComplaints(filters?: any): Promise<CustomerComplaint[]> {
    return [];
  }

  static async getComplaint(id: string): Promise<CustomerComplaint | null> {
    return null;
  }

  static async createComplaint(data: Partial<CustomerComplaint>): Promise<CustomerComplaint> {
    return {} as CustomerComplaint;
  }

  static async getOpenComplaints(): Promise<CustomerComplaint[]> {
    return [];
  }

  // Dashboard & Analytics
  static async getDashboardStats(): Promise<DashboardStats> {
    return {} as DashboardStats;
  }

  static async getSLAPerformanceReport(
    startDate: Date,
    endDate: Date
  ): Promise<any> {
    return {};
  }

  static async getTechnicianPerformanceReport(
    startDate: Date,
    endDate: Date
  ): Promise<any> {
    return {};
  }

  static async getFirstTimeFixRateReport(
    startDate: Date,
    endDate: Date
  ): Promise<any> {
    return {};
  }

  static async getNPSReport(startDate: Date, endDate: Date): Promise<any> {
    return {};
  }

  // Knowledge Base - FAQs (persisted via NestJS)
  static async getKnowledgeFaqs(search?: string): Promise<KnowledgeFaq[]> {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiRequest<KnowledgeFaq[]>(
      `/after-sales-service/knowledge-faqs${qs}`,
    );
  }

  // Knowledge Base - Manuals (persisted via NestJS)
  static async getKnowledgeManuals(search?: string): Promise<KnowledgeManual[]> {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiRequest<KnowledgeManual[]>(
      `/after-sales-service/knowledge-manuals${qs}`,
    );
  }

  // Billing - Payment collections (persisted via NestJS)
  static async getServicePayments(): Promise<ServicePayment[]> {
    return apiRequest<ServicePayment[]>(`/after-sales/billing/payments`);
  }

  // Service Requests (live via NestJS domain backend)
  static async getServiceRequestsLive(filters?: {
    status?: string;
    priority?: string;
    customerId?: string;
    assignedTo?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.priority) params.set('priority', filters.priority);
    if (filters?.customerId) params.set('customerId', filters.customerId);
    if (filters?.assignedTo) params.set('assignedTo', filters.assignedTo);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<any[]>(`/after-sales/service-requests${qs}`);
  }

  // Installations (live via NestJS domain backend)
  static async getInstallationsLive(filters?: {
    status?: string;
    customerId?: string;
    teamLeaderId?: string;
  }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.customerId) params.set('customerId', filters.customerId);
    if (filters?.teamLeaderId) params.set('teamLeaderId', filters.teamLeaderId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<any[]>(`/after-sales/installations${qs}`);
  }
}

export default AfterSalesManagementService;
