export interface LeadFormData {
  // Basic Information
  firstName: string;
  lastName: string;
  title?: string;
  company: string;
  website?: string;
  industry?: string;
  employeeCount?: string;
  annualRevenue?: string;

  // Contact Information
  email: string;
  phone?: string;
  mobile?: string;
  fax?: string;

  // Address Information
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;

  // Lead Details
  status?: string;
  rating?: string;
  leadSource: string;
  leadSubSource?: string;
  referredBy?: string;
  campaign?: string;

  // Opportunity Information
  estimatedValue?: number;
  estimatedCloseDate?: string;
  probability?: number;
  productInterest?: string[];
  customProducts?: string[];

  // Assignment & Ownership
  assignedTo?: string;
  teamAssignment?: string;

  // Additional Details
  description?: string;
  tags?: string[];
  customFields?: Record<string, any>;

  // Social Media
  linkedIn?: string;
  twitter?: string;
  facebook?: string;

  // Compliance & Privacy
  gdprConsent?: boolean;
  emailOptIn?: boolean;
  smsOptIn?: boolean;
  doNotCall?: boolean;

  // Lead Score
  leadScore?: number;

  // Attachments
  attachments?: Array<{
    id: string;
    name: string;
    size: number;
    type: string;
    url: string;
    uploadedAt: string;
  }>;
}
