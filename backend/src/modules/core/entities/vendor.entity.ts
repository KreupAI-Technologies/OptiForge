import {
  AfterLoad,
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum VendorType {
  MANUFACTURER = 'Manufacturer',
  DISTRIBUTOR = 'Distributor',
  SERVICE_PROVIDER = 'Service Provider',
  RAW_MATERIAL_SUPPLIER = 'Raw Material Supplier',
  CONTRACTOR = 'Contractor',
}

export enum VendorStatus {
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
  SUSPENDED = 'Suspended',
  BLACKLISTED = 'Blacklisted',
  PROSPECTIVE = 'Prospective',
  // Procurement onboarding states (the procurement API shows them in
  // snake_case: on_hold, documentation_pending, onboarded).
  ON_HOLD = 'On Hold',
  DOCUMENTATION_PENDING = 'Documentation Pending',
  ONBOARDED = 'Onboarded',
}

export enum VendorRating {
  EXCELLENT = 'Excellent',
  GOOD = 'Good',
  FAIR = 'Fair',
  POOR = 'Poor',
  NO_RATING = 'No Rating',
}

/**
 * The one vendor (supplier) master of a company. Procurement (POs, RFQs,
 * receipts, supplier invoices, scorecards) and finance (payments, AP) both
 * read and write this table, so a vendor's id is the same everywhere. The
 * procurement API (`/procurement/vendors`) shows it in its own shape:
 * `legalName` for `vendorName`, snake_case status, payment terms as an object.
 * (`procurement_vendors` was merged into it: migration VendorMaster.)
 */
@Unique('UQ_vendors_company_vendorCode', ['companyId', 'vendorCode'])
@Index('IDX_vendors_company_status', ['companyId', 'status'])
@Entity('vendors')
export class Vendor {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  vendorCode: string;

  @Column({ length: 255 })
  vendorName: string;

  @Column({
    type: 'enum',
    enum: VendorType,
    default: VendorType.MANUFACTURER,
  })
  vendorType: VendorType;

  @Column({ type: 'varchar', length: 30, default: VendorStatus.PROSPECTIVE })
  status: VendorStatus;

  /** Name the vendor trades under, when it differs from vendorName (the legal name). */
  @Column({ type: 'varchar', length: 255, nullable: true })
  tradeName: string | null;

  // Contact Information
  @Column({ length: 255, nullable: true })
  contactPerson: string;

  @Column({ length: 255, nullable: true })
  email: string;

  @Column({ length: 50, nullable: true })
  phone: string;

  @Column({ length: 50, nullable: true })
  mobile: string;

  @Column({ length: 50, nullable: true })
  fax: string;

  @Column({ length: 255, nullable: true })
  website: string;

  // Address Information
  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ length: 255, nullable: true })
  city: string;

  @Column({ length: 100, nullable: true })
  state: string;

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ length: 20, nullable: true })
  zipCode: string;

  // Tax Information
  @Column({ length: 50, nullable: true })
  taxId: string;

  @Column({ length: 50, nullable: true })
  gstNumber: string;

  @Column({ length: 50, nullable: true })
  panNumber: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  cinNumber: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  msmeRegistration: string | null;

  @Column({ default: false })
  isTaxDeducted: boolean;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tdsRate: number;

  // Financial Information
  @Column({ type: 'int', default: 30 })
  paymentTermsDays: number;

  @Column({ length: 100, nullable: true })
  paymentTerms: string;

  /** Structured terms from procurement, e.g. { netDays, paymentMethod, discountTerms }. */
  @Column({ type: 'jsonb', nullable: true })
  paymentTermsDetail: Record<string, any> | null;

  @Column({ default: 'INR', length: 3 })
  currency: string;

  // Banking Information
  @Column({ length: 255, nullable: true })
  bankName: string;

  @Column({ length: 100, nullable: true })
  bankAccountNumber: string;

  @Column({ length: 50, nullable: true })
  ifscCode: string;

  @Column({ length: 50, nullable: true })
  swiftCode: string;

  @Column({ length: 255, nullable: true })
  beneficiaryName: string;

  /** Procurement's bank block ({ bankName, branch, accountNumber, ifscCode, accountType }). */
  @Column({ type: 'jsonb', nullable: true })
  bankDetails: Record<string, any> | null;

  // Contacts and addresses as procurement keeps them (the single
  // contactPerson / address fields above hold the primary one).
  @Column({ type: 'jsonb', nullable: true })
  contactPersons: Array<Record<string, any>> | null;

  @Column({ type: 'jsonb', nullable: true })
  addresses: Array<Record<string, any>> | null;

  // Performance Metrics
  @Column({
    type: 'enum',
    enum: VendorRating,
    default: VendorRating.NO_RATING,
  })
  qualityRating: VendorRating;

  @Column({
    type: 'enum',
    enum: VendorRating,
    default: VendorRating.NO_RATING,
  })
  deliveryRating: VendorRating;

  @Column({
    type: 'enum',
    enum: VendorRating,
    default: VendorRating.NO_RATING,
  })
  priceRating: VendorRating;

  @Column({
    type: 'enum',
    enum: VendorRating,
    default: VendorRating.NO_RATING,
  })
  overallRating: VendorRating;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  onTimeDeliveryPercentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  defectRate: number;

  @Column({ type: 'int', default: 0 })
  leadTimeDays: number;

  /** Procurement rating, 0 to 5. */
  @Column({ type: 'decimal', precision: 3, scale: 1, default: 0 })
  rating: number;

  // Business Classification
  @Column({ type: 'text', nullable: true })
  productsSupplied: string;

  @Column({ type: 'text', nullable: true })
  servicesProvided: string;

  @Column({ length: 100, nullable: true })
  category: string;

  @Column({ type: 'varchar', nullable: true })
  buyerId: string;

  @Column({ length: 255, nullable: true })
  buyerName: string;

  @Column({ type: 'jsonb', nullable: true })
  categories: Array<string | { name?: string }> | null;

  @Column({ type: 'jsonb', nullable: true })
  specificMaterials: string[] | null;

  // Certifications
  @Column({ default: false })
  isISO9001Certified: boolean;

  @Column({ default: false })
  isISO14001Certified: boolean;

  /** A list of certificates, or procurement's { iso9001, iso14001, ... } flags. */
  @Column({ type: 'json', nullable: true })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  certifications: any;

  /** Onboarding documents and document requests. */
  @Column({ type: 'jsonb', nullable: true })
  documents: Array<Record<string, any>> | null;

  // Balances (calculated fields)
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  outstandingPayables: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalPurchases: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  lastPurchaseAmount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastPurchaseDate: Date;

  @Column({ type: 'int', default: 0 })
  totalPOs: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalSpendYTD: number;

  @Column({ type: 'date', nullable: true })
  registeredDate: Date | null;

  @Column({ type: 'date', nullable: true })
  lastOrderDate: Date | null;

  // Approval Workflow
  @Column({ default: false })
  isApproved: boolean;

  @Column({ nullable: true, length: 100 })
  approvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  // Additional Information
  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'json', nullable: true })
  customFields: Record<string, any>;

  @Column({ type: 'json', nullable: true })
  attachments: {
    fileName: string;
    fileUrl: string;
    uploadedBy: string;
    uploadedAt: Date;
  }[];

  // Metadata
  @Column({ nullable: true, length: 100 })
  createdBy: string;

  @Column({ nullable: true, length: 100 })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Virtual fields
  averageRating?: number;
  paymentStatus?: string;
  /** vendorName, under the name procurement screens use. */
  legalName?: string;

  @AfterLoad()
  protected fillLegalName(): void {
    this.legalName = this.vendorName;
  }
}
