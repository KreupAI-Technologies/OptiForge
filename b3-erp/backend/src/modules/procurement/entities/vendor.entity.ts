/**
 * Procurement uses the company's one vendor master (table `vendors`), the same
 * record finance pays. `procurement_vendors` was merged into it (migration
 * VendorMaster); this re-export keeps procurement imports working.
 */
export { Vendor, VendorStatus, VendorType, VendorRating } from '../../core/entities/vendor.entity';
