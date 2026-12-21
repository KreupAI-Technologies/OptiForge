/**
 * Create / edit forms of the logistics list pages, by API resource. Field
 * names are the backend entity / DTO properties.
 */
import type { FieldDef } from './RecordDialogs';
import { LogisticsService } from '@/services/logistics.service';

const opts = (values: string[]) => values;

export const vehicleOptions = async () =>
  ((await LogisticsService.getVehicles()) ?? []).map((v: any) => ({
    value: String(v.id),
    label: [v.registrationNumber ?? v.vehicleCode, v.vehicleName].filter(Boolean).join(' · '),
  }));

export const driverOptions = async () =>
  ((await LogisticsService.getDrivers()) ?? []).map((d: any) => ({
    value: String(d.id),
    label: [d.driverCode, d.fullName ?? [d.firstName, d.lastName].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
  }));

export const routeOptions = async () =>
  ((await LogisticsService.getRoutes()) ?? []).map((r: any) => ({
    value: String(r.id),
    label: [r.routeCode, r.routeName].filter(Boolean).join(' · '),
  }));

export const shipmentOptions = async () =>
  ((await LogisticsService.getShipments()) ?? []).map((s: any) => ({
    value: String(s.id),
    label: [s.shipmentNumber, s.destinationName ?? s.customerName].filter(Boolean).join(' · '),
  }));

export const TRIP_FIELDS: FieldDef[] = [
  { name: 'tripNumber', label: 'Trip number', required: true },
  { name: 'tripType', label: 'Trip type', type: 'select', options: opts(['Delivery', 'Pickup', 'Round Trip', 'Multi-drop', 'Empty Run']) },
  { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, optionsFrom: vehicleOptions },
  { name: 'driverId', label: 'Driver', type: 'select', required: true, optionsFrom: driverOptions },
  { name: 'routeId', label: 'Route', type: 'select', optionsFrom: routeOptions },
  { name: 'referenceNumber', label: 'Reference' },
  { name: 'originName', label: 'Origin', required: true },
  { name: 'originAddress', label: 'Origin address', required: true },
  { name: 'destinationName', label: 'Destination', required: true },
  { name: 'destinationAddress', label: 'Destination address', required: true },
  { name: 'plannedStartTime', label: 'Planned start', type: 'datetime-local', required: true },
  { name: 'plannedEndTime', label: 'Planned end', type: 'datetime-local', required: true },
  { name: 'plannedDistance', label: 'Planned distance (km)', type: 'number', required: true },
  { name: 'estimatedDurationMinutes', label: 'Estimated duration (min)', type: 'number', required: true },
  { name: 'loadWeight', label: 'Load weight (kg)', type: 'number' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export const VEHICLE_FIELDS: FieldDef[] = [
  { name: 'vehicleCode', label: 'Vehicle code', required: true },
  { name: 'registrationNumber', label: 'Registration number', required: true },
  { name: 'vehicleName', label: 'Name', required: true },
  { name: 'vehicleType', label: 'Type', type: 'select', options: opts(['Truck', 'Van', 'Pickup', 'Trailer', 'Container', 'Tanker', 'Refrigerated', 'Flatbed', 'Motorcycle']) },
  { name: 'ownershipType', label: 'Ownership', type: 'select', options: opts(['Own', 'Leased', 'Rented', 'Contracted']) },
  { name: 'fuelType', label: 'Fuel', type: 'select', options: opts(['Petrol', 'Diesel', 'CNG', 'LPG', 'Electric', 'Hybrid']) },
  { name: 'make', label: 'Make', required: true },
  { name: 'model', label: 'Model', required: true },
  { name: 'year', label: 'Year', type: 'number', required: true },
  { name: 'loadCapacity', label: 'Load capacity (kg)', type: 'number', required: true },
  { name: 'registrationDate', label: 'Registration date', type: 'date', required: true },
  { name: 'registrationExpiryDate', label: 'Registration expiry', type: 'date', required: true },
  { name: 'insuranceCompany', label: 'Insurer' },
  { name: 'insurancePolicyNumber', label: 'Policy number' },
  { name: 'insuranceExpiryDate', label: 'Insurance expiry', type: 'date' },
  { name: 'currentOdometerReading', label: 'Odometer (km)', type: 'number' },
  { name: 'hasGpsTracking', label: 'GPS tracking', type: 'checkbox' },
  { name: 'gpsDeviceId', label: 'GPS device id' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export const DRIVER_FIELDS: FieldDef[] = [
  { name: 'driverCode', label: 'Driver code', required: true },
  { name: 'firstName', label: 'First name', required: true },
  { name: 'lastName', label: 'Last name', required: true },
  { name: 'fullName', label: 'Full name', required: true },
  { name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: true },
  { name: 'gender', label: 'Gender', type: 'select', required: true, options: opts(['Male', 'Female', 'Other']) },
  { name: 'email', label: 'Email', required: true },
  { name: 'mobileNumber', label: 'Mobile', required: true },
  { name: 'currentAddress', label: 'Address', required: true, wide: true },
  { name: 'licenseNumber', label: 'Licence number', required: true },
  {
    name: 'licenseType',
    label: 'Licence type',
    type: 'select',
    required: true,
    options: opts([
      'Light Motor Vehicle (LMV)',
      'Heavy Motor Vehicle (HMV)',
      'Heavy Goods Motor Vehicle (HGMV)',
      'Heavy Passenger Motor Vehicle (HPMV)',
      'Motorcycle With Gear (MCWG)',
      'Motorcycle Without Gear (MCWOG)',
    ]),
  },
  { name: 'licenseIssueDate', label: 'Licence issued', type: 'date', required: true },
  { name: 'licenseExpiryDate', label: 'Licence expiry', type: 'date', required: true },
  { name: 'joiningDate', label: 'Joining date', type: 'date', required: true },
  { name: 'experienceYears', label: 'Experience (years)', type: 'number', required: true },
  { name: 'emergencyContactName', label: 'Emergency contact' },
  { name: 'emergencyContactPhone', label: 'Emergency phone' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export const FUEL_FIELDS: FieldDef[] = [
  { name: 'fuelId', label: 'Fuel record no.', required: true },
  { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, optionsFrom: vehicleOptions },
  { name: 'vehicleNumber', label: 'Vehicle number', required: true },
  { name: 'driverName', label: 'Driver' },
  { name: 'fuelType', label: 'Fuel', type: 'select', required: true, options: opts(['diesel', 'petrol', 'cng', 'electric']) },
  { name: 'quantity', label: 'Quantity (L)', type: 'number', required: true },
  { name: 'unitPrice', label: 'Unit price', type: 'number', required: true },
  { name: 'totalCost', label: 'Total cost', type: 'number', required: true },
  { name: 'fuelStation', label: 'Fuel station' },
  { name: 'location', label: 'Location' },
  { name: 'odometer', label: 'Odometer (km)', type: 'number', required: true },
  { name: 'previousOdometer', label: 'Previous odometer (km)', type: 'number' },
  { name: 'fillType', label: 'Fill type', type: 'select', options: opts(['full-tank', 'partial', 'top-up']) },
  { name: 'paymentMethod', label: 'Payment', type: 'select', options: opts(['cash', 'card', 'fuel-card', 'credit']) },
  { name: 'invoiceNumber', label: 'Invoice number' },
  { name: 'filledDate', label: 'Date', type: 'date', required: true },
  { name: 'filledTime', label: 'Time', placeholder: 'HH:MM' },
  { name: 'status', label: 'Status', type: 'select', options: opts(['pending', 'verified', 'approved', 'disputed']) },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export const ROUTE_FIELDS: FieldDef[] = [
  { name: 'routeCode', label: 'Route code', required: true },
  { name: 'routeName', label: 'Route name', required: true },
  { name: 'originName', label: 'Origin', required: true },
  { name: 'originAddress', label: 'Origin address', required: true },
  { name: 'originCity', label: 'Origin city' },
  { name: 'destinationName', label: 'Destination', required: true },
  { name: 'destinationAddress', label: 'Destination address', required: true },
  { name: 'destinationCity', label: 'Destination city' },
  { name: 'totalDistance', label: 'Distance (km)', type: 'number', required: true },
  { name: 'estimatedDurationMinutes', label: 'Duration (min)', type: 'number', required: true },
  { name: 'estimatedTollCharges', label: 'Tolls', type: 'number' },
  { name: 'description', label: 'Description', type: 'textarea' },
];

export const FREIGHT_CHARGE_FIELDS: FieldDef[] = [
  { name: 'shipmentId', label: 'Shipment', type: 'select', optionsFrom: shipmentOptions },
  {
    name: 'chargeType',
    label: 'Charge type',
    type: 'select',
    required: true,
    options: opts(['Base Freight', 'Fuel Surcharge', 'Handling', 'Loading', 'Unloading', 'Insurance', 'Packaging', 'Documentation', 'Toll', 'Detention', 'Demurrage', 'Weight Charges', 'Distance Charges']),
  },
  { name: 'chargeName', label: 'Description', required: true },
  { name: 'calculationMethod', label: 'Calculation', type: 'select', options: opts(['Flat Rate', 'Per Kg', 'Per Km', 'Per Package', 'Per Hour', 'Per Day', 'Percentage']) },
  { name: 'quantity', label: 'Quantity', type: 'number' },
  { name: 'rate', label: 'Rate', type: 'number', required: true },
  { name: 'baseAmount', label: 'Base amount', type: 'number', required: true },
  { name: 'taxPercentage', label: 'Tax %', type: 'number' },
  { name: 'taxAmount', label: 'Tax amount', type: 'number' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export const TRACKING_EXCEPTION_FIELDS: FieldDef[] = [
  { name: 'eventNumber', label: 'Event number', required: true },
  { name: 'shipmentId', label: 'Shipment', type: 'select', optionsFrom: shipmentOptions },
  {
    name: 'eventType',
    label: 'Event',
    type: 'select',
    required: true,
    options: opts(['Exception', 'Delayed', 'On Hold', 'Delivery Attempted', 'Returned']),
  },
  { name: 'severity', label: 'Severity', type: 'select', required: true, options: opts(['Info', 'Warning', 'Error', 'Critical']) },
  { name: 'exceptionType', label: 'Exception type', placeholder: 'Delay, Damage, Accident, Weather…' },
  { name: 'exceptionReason', label: 'Reason', wide: true },
  { name: 'locationName', label: 'Location', required: true },
  { name: 'eventTimestamp', label: 'When', type: 'datetime-local', required: true },
  { name: 'delayMinutes', label: 'Delay (min)', type: 'number' },
  { name: 'description', label: 'Description', type: 'textarea', required: true },
];

export const LOAD_PLAN_FIELDS: FieldDef[] = [
  { name: 'loadPlanCode', label: 'Load plan code', required: true },
  { name: 'loadPlanName', label: 'Name' },
  { name: 'planDate', label: 'Plan date', type: 'date', required: true, asDateTime: true },
  { name: 'planType', label: 'Plan type', type: 'select', required: true, options: opts(['FTL', 'LTL', 'Milk Run', 'Consolidated']) },
  { name: 'vehicleType', label: 'Vehicle type' },
  { name: 'vehicleCapacity', label: 'Vehicle capacity (kg)', type: 'number' },
  { name: 'totalShipments', label: 'Shipments', type: 'number', required: true },
  { name: 'totalWeight', label: 'Total weight (kg)', type: 'number' },
  { name: 'originWarehouse', label: 'Origin warehouse' },
  { name: 'destinationZone', label: 'Destination zone' },
  { name: 'assignedVehicleId', label: 'Vehicle', type: 'select', optionsFrom: vehicleOptions },
  { name: 'status', label: 'Status', type: 'select', required: true, options: opts(['Draft', 'Planned', 'Confirmed', 'Loading', 'Dispatched', 'Cancelled']) },
  { name: 'remarks', label: 'Remarks', type: 'textarea' },
];

export const DRIVER_COMPLIANCE_FIELDS: FieldDef[] = [
  { name: 'complianceCode', label: 'Compliance code', required: true },
  { name: 'driverId', label: 'Driver', type: 'select', required: true, optionsFrom: driverOptions },
  { name: 'complianceType', label: 'Type', type: 'select', required: true, options: opts(['Driving Licence', 'Medical Fitness', 'Police Verification', 'Training Certificate', 'Hazmat Certificate', 'Identity Proof']) },
  { name: 'documentName', label: 'Document', required: true },
  { name: 'documentNumber', label: 'Document number' },
  { name: 'issueDate', label: 'Issued', type: 'date', asDateTime: true },
  { name: 'expiryDate', label: 'Expires', type: 'date', asDateTime: true },
  { name: 'issuingAuthority', label: 'Issuing authority' },
  { name: 'verificationStatus', label: 'Verification', type: 'select', required: true, options: opts(['Pending', 'Verified', 'Rejected', 'Expired']) },
  { name: 'documentUrl', label: 'Document link', wide: true },
  { name: 'reminderDays', label: 'Remind days before expiry', type: 'number' },
  { name: 'remarks', label: 'Remarks', type: 'textarea' },
];
