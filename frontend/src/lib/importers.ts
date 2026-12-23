import type { Importer, ImportField, ImportRecord } from '@/components/data-grid/import-rows';
import { apiClient } from '@/services/api/client';
import { commonMastersService } from '@/services/common-masters.service';

/**
 * What the Import button of a table can load: the columns of the file, and how
 * a row is saved: through the endpoint the page's own form uses, or the server's
 * own import, so the server checks it either way. Used as <DataGrid importer="vendors">.
 */

type Extra = Omit<ImportField, 'key' | 'label' | 'required'>;

const need = (key: string, label: string, extra: Extra = {}): ImportField => ({ key, label, required: true, ...extra });
const may = (key: string, label: string, extra: Extra = {}): ImportField => ({ key, label, ...extra });
const num: Extra = { kind: 'number' };
const day: Extra = { kind: 'date', example: '2027-01-26' };
const oneOf = (...choices: string[]): Extra => ({ kind: 'choice', choices });

const CONTACT = [
  may('contactPerson', 'Contact person'),
  may('email', 'Email'),
  may('phone', 'Phone'),
  may('mobile', 'Mobile'),
  may('website', 'Website'),
];

const post = (endpoint: string) => (record: ImportRecord) => apiClient.post(endpoint, record);

/** A master the server can import itself; it also turns away duplicates. */
const master = (entity: string, noun: string, fields: ImportField[]): Importer => {
  const createMany = async (records: ImportRecord[]) => {
    const rows = records.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)])));
    const { errors } = await commonMastersService.bulkCreate(entity, rows);
    return new Map(errors.map((e) => [e.row - 1, e.reason]));
  };
  return {
    noun,
    fields,
    createMany,
    create: async (record) => {
      const problem = (await createMany([record])).get(0);
      if (problem) throw new Error(problem);
    },
  };
};

interface Linked {
  id: string;
  [name: string]: unknown;
}

/**
 * Replaces the code or name typed in the file by the id of the record it names.
 * The list is read once per import dialog.
 */
function withLinks(
  create: Importer['create'],
  links: { field: string; idKey: string; label: string; endpoint: string; names: string[] }[],
): Importer['create'] {
  const lists = new Map<string, Promise<Linked[]>>();
  const load = (endpoint: string) => {
    let list = lists.get(endpoint);
    if (!list) {
      list = apiClient.get<Linked[] | { items?: Linked[] }>(endpoint).then(({ data }) => (Array.isArray(data) ? data : (data?.items ?? [])));
      list.catch(() => lists.delete(endpoint));
      lists.set(endpoint, list);
    }
    return list;
  };
  return async (record) => {
    const out = { ...record };
    for (const link of links) {
      const typed = out[link.field];
      delete out[link.field];
      if (typed === undefined) continue;
      const wanted = String(typed).trim().toLowerCase();
      const hit = (await load(link.endpoint)).find((x) => link.names.some((n) => String(x[n] ?? '').trim().toLowerCase() === wanted));
      if (!hit) throw new Error(`${link.label} "${typed}" was not found`);
      out[link.idKey] = hit.id;
    }
    return create(out);
  };
}

const UOM_LINK = { field: 'uom', idKey: 'uomId', label: 'Unit', endpoint: '/common-masters/uoms', names: ['code', 'name'] };

export const importers: Record<string, Importer> = {
  // ---- Trading partners ----
  customers: master('customers', 'customers', [
    need('customerCode', 'Customer code', { aliases: ['Code'], example: 'CUST-101' }),
    need('customerName', 'Customer name', { aliases: ['Name', 'Company'], example: 'Harbour Kitchens' }),
    ...CONTACT,
  ]),
  vendors: master('vendors', 'vendors', [
    need('vendorCode', 'Vendor code', { aliases: ['Code', 'Supplier code'], example: 'VEN-101' }),
    need('vendorName', 'Vendor name', { aliases: ['Name', 'Supplier'], example: 'Sterling Steels' }),
    ...CONTACT,
  ]),
  'customer-categories': master('customer-categories', 'customer categories', [
    need('code', 'Code', { example: 'KEY' }),
    need('name', 'Name', { example: 'Key accounts' }),
    may('description', 'Description'),
    may('classification', 'Classification'),
  ]),
  'vendor-categories': master('vendor-categories', 'vendor categories', [
    need('name', 'Name', { example: 'Sheet metal' }),
    may('description', 'Description'),
  ]),
  territories: master('territories', 'territories', [
    need('code', 'Code', { example: 'SOUTH' }),
    need('name', 'Name', { example: 'South India' }),
  ]),

  // ---- Items ----
  items: {
    noun: 'items',
    fields: [
      need('code', 'Item code', { aliases: ['Code', 'SKU'], example: 'RM-SS304-2' }),
      need('name', 'Item name', { aliases: ['Name'], example: 'SS 304 sheet 2 mm' }),
      need('itemType', 'Item type', { aliases: ['Type'], example: 'Raw Material' }),
      need('uom', 'Unit', { aliases: ['UOM', 'Unit of measure'], example: 'KG' }),
      may('category', 'Category'),
      may('description', 'Description'),
      may('purchasePrice', 'Purchase price', num),
      may('sellingPrice', 'Selling price', num),
      may('minStockLevel', 'Minimum stock', num),
      may('maxStockLevel', 'Maximum stock', num),
      may('reorderLevel', 'Reorder level', num),
      may('reorderQuantity', 'Reorder quantity', num),
    ],
    create: withLinks(post('/common-masters/items'), [
      UOM_LINK,
      { field: 'category', idKey: 'categoryId', label: 'Category', endpoint: '/common-masters/item-categories', names: ['name'] },
    ]),
  },
  'item-categories': master('item-categories', 'item categories', [need('name', 'Name', { aliases: ['Category'], example: 'Raw material' })]),
  'item-groups': {
    noun: 'item groups',
    fields: [need('name', 'Name', { aliases: ['Group'], example: 'Fasteners' }), need('category', 'Category', { example: 'Raw material' })],
    create: withLinks(post('/common-masters/item-groups'), [
      { field: 'category', idKey: 'categoryId', label: 'Category', endpoint: '/common-masters/item-categories', names: ['name'] },
    ]),
  },
  brands: master('brands', 'brands', [need('name', 'Name', { aliases: ['Brand'], example: 'Hettich' })]),
  uoms: master('uoms', 'units of measure', [need('code', 'Code', { example: 'KG' }), need('name', 'Name', { example: 'Kilogram' })]),
  'hsn-sacs': master('hsn-sacs', 'HSN and SAC codes', [
    need('code', 'Code', { aliases: ['HSN', 'SAC'], example: '7219' }),
    may('description', 'Description'),
    may('gstPercentage', 'GST %', { ...num, aliases: ['GST rate'], example: '18' }),
  ]),
  'price-lists': {
    noun: 'price lists',
    fields: [
      need('priceListCode', 'Code', { example: 'PL-2027' }),
      need('priceListName', 'Name', { example: 'Dealer prices 2027' }),
      need('effectiveFrom', 'Valid from', day),
      may('effectiveTo', 'Valid to', day),
      may('currency', 'Currency', { example: 'INR' }),
      may('description', 'Description'),
    ],
    create: post('/common-masters/price-lists'),
  },

  // ---- Finance ----
  taxes: master('taxes', 'taxes', [
    need('taxCode', 'Tax code', { aliases: ['Code'], example: 'GST18' }),
    need('taxName', 'Tax name', { aliases: ['Name'], example: 'GST 18%' }),
    need('taxType', 'Tax type', { aliases: ['Type'], example: 'GST' }),
    need('rate', 'Rate %', { ...num, example: '18' }),
    may('description', 'Description'),
  ]),
  'cost-centers': master('cost-centers', 'cost centers', [
    need('code', 'Code', { example: 'CC-FAB' }),
    need('name', 'Name', { example: 'Fabrication' }),
  ]),
  currencies: master('currencies', 'currencies', [
    need('code', 'Code', { example: 'AED' }),
    need('name', 'Name', { example: 'UAE dirham' }),
    may('symbol', 'Symbol'),
    may('decimalDigits', 'Decimals', num),
  ]),
  'payment-terms': {
    noun: 'payment terms',
    fields: [
      need('termCode', 'Code', { example: 'NET30' }),
      need('termName', 'Name', { example: 'Net 30 days' }),
      need('paymentType', 'Payment type', { example: 'net_days' }),
      may('dueDays', 'Due days', { ...num, example: '30' }),
      may('description', 'Description'),
    ],
    create: post('/common-masters/payment-terms'),
  },
  'bank-accounts': {
    noun: 'bank accounts',
    fields: [
      need('accountCode', 'Account code', { example: 'BANK-02' }),
      need('accountName', 'Account name', { example: 'Operations account' }),
      need('bankName', 'Bank', { example: 'State Bank of India' }),
      need('branchName', 'Branch', { example: 'Peenya' }),
      need('accountNumber', 'Account number'),
      need('accountType', 'Account type', oneOf('Current', 'Savings', 'Overdraft', 'Fixed Deposit', 'Cash Credit')),
      may('ifscCode', 'IFSC'),
      may('currency', 'Currency', { example: 'INR' }),
      may('openingBalance', 'Opening balance', num),
    ],
    create: post('/finance/bank-accounts'),
  },
  'fixed-assets': {
    noun: 'fixed assets',
    fields: [
      need('assetCode', 'Asset code', { aliases: ['Code'], example: 'FA-0101' }),
      need('assetName', 'Asset name', { aliases: ['Name'], example: 'Press brake 110 t' }),
      need('assetCategory', 'Category', { example: 'Plant and machinery' }),
      need('acquisitionDate', 'Acquired on', day),
      need('acquisitionCost', 'Cost', { ...num, example: '1850000' }),
      need(
        'depreciationMethod',
        'Depreciation method',
        oneOf('Straight Line', 'Written Down Value (Reducing Balance)', 'Double Declining Balance', 'Units of Production', 'Sum of Years Digits'),
      ),
      need('usefulLifeYears', 'Useful life (years)', { ...num, example: '10' }),
      need('depreciationStartDate', 'Depreciation from', day),
      may('salvageValue', 'Salvage value', num),
      may('location', 'Location'),
      may('department', 'Department'),
      may('manufacturer', 'Manufacturer'),
      may('model', 'Model'),
      may('serialNumber', 'Serial number'),
    ],
    create: post('/finance/fixed-assets'),
  },

  // ---- People ----
  employees: {
    noun: 'employees',
    fields: [
      may('employeeCode', 'Employee code', { aliases: ['Employee ID', 'Code'] }),
      need('firstName', 'First name', { example: 'Asha' }),
      need('lastName', 'Last name', { example: 'Menon' }),
      need('dateOfBirth', 'Date of birth', { kind: 'date', example: '1994-05-18' }),
      need('gender', 'Gender', oneOf('Male', 'Female', 'Other')),
      need('personalEmail', 'Personal email', { aliases: ['Email'], example: 'asha@example.com' }),
      need('mobileNumber', 'Mobile', { aliases: ['Phone'], example: '9800000000' }),
      need('currentAddress', 'Address', { example: '12 Lake Road, Kochi' }),
      need('department', 'Department', { example: 'Production' }),
      need('designation', 'Designation', { example: 'Operator' }),
      need('employmentType', 'Employment type', oneOf('Full Time', 'Part Time', 'Contract', 'Intern', 'Consultant', 'Temporary')),
      need('joiningDate', 'Joining date', day),
      need('basicSalary', 'Basic salary', { ...num, example: '18000' }),
      need('grossSalary', 'Gross salary', { ...num, example: '26000' }),
      may('companyEmail', 'Work email'),
      may('panNumber', 'PAN'),
      may('bankName', 'Bank'),
      may('accountNumber', 'Account number'),
      may('ifscCode', 'IFSC'),
    ],
    create: withLinks(post('/hr/employees'), [
      { field: 'department', idKey: 'departmentId', label: 'Department', endpoint: '/hr/departments', names: ['code', 'name'] },
      { field: 'designation', idKey: 'designationId', label: 'Designation', endpoint: '/hr/designations', names: ['code', 'title'] },
    ]),
  },
  departments: {
    noun: 'departments',
    fields: [
      need('code', 'Code', { example: 'FAB' }),
      need('name', 'Name', { aliases: ['Department'], example: 'Fabrication' }),
      may('description', 'Description'),
      may('location', 'Location'),
      may('email', 'Email'),
      may('phone', 'Phone'),
    ],
    create: post('/hr/departments'),
  },
  designations: master('designations', 'designations', [
    need('code', 'Code', { example: 'SUP' }),
    need('name', 'Name', { aliases: ['Designation', 'Title'], example: 'Supervisor' }),
    may('level', 'Level', num),
    may('grade', 'Grade'),
  ]),
  holidays: {
    noun: 'holidays',
    fields: [
      need('name', 'Name', { aliases: ['Holiday'], example: 'Republic Day' }),
      need('date', 'Date', day),
      may('holidayType', 'Type', { example: 'National' }),
      may('description', 'Description'),
    ],
    create: post('/common-masters/holidays'),
  },
  shifts: {
    noun: 'shifts',
    fields: [
      need('code', 'Code', { example: 'N1' }),
      need('name', 'Name', { example: 'Night' }),
      need('startTime', 'Start', { example: '22:00' }),
      need('endTime', 'End', { example: '06:00' }),
    ],
    create: post('/common-masters/shifts'),
  },
  skills: {
    noun: 'skills',
    fields: [
      need('name', 'Name', { aliases: ['Skill'], example: 'TIG welding' }),
      may('category', 'Category'),
      may('description', 'Description'),
    ],
    create: post('/common-masters/skills'),
  },

  // ---- Plant and stores ----
  warehouses: master('warehouses', 'warehouses', [
    need('warehouseCode', 'Warehouse code', { aliases: ['Code'], example: 'WH-03' }),
    need('warehouseName', 'Warehouse name', { aliases: ['Name'], example: 'Finished goods store' }),
    may('addressLine1', 'Address'),
    may('city', 'City'),
    may('state', 'State'),
    may('postalCode', 'PIN code'),
    may('country', 'Country'),
    may('contactPerson', 'Contact person'),
    may('phone', 'Phone'),
    may('email', 'Email'),
  ]),
  'stock-warehouses': {
    noun: 'warehouses',
    fields: [
      need('warehouseCode', 'Warehouse code', { aliases: ['Code'], example: 'WH-03' }),
      need('warehouseName', 'Warehouse name', { aliases: ['Name'], example: 'Finished goods store' }),
      may(
        'warehouseType',
        'Type',
        oneOf('Main Warehouse', 'Branch Warehouse', 'Transit Warehouse', 'Vendor Managed', 'Customer Location', 'Quarantine', 'Scrap Yard'),
      ),
      may('addressLine1', 'Address'),
      may('city', 'City'),
      may('state', 'State'),
      may('postalCode', 'PIN code'),
      may('country', 'Country'),
      may('contactPerson', 'Contact person'),
      may('phone', 'Phone'),
      may('storageCapacity', 'Capacity', num),
    ],
    create: post('/inventory/warehouses'),
  },
  'stock-locations': {
    noun: 'storage locations',
    fields: [
      need('warehouse', 'Warehouse', { example: 'WH-01' }),
      need('locationCode', 'Location code', { aliases: ['Code', 'Bin'], example: 'A-01-03' }),
      need('locationName', 'Location name', { aliases: ['Name'], example: 'Aisle A, rack 1, shelf 3' }),
      may(
        'locationType',
        'Type',
        oneOf('Bin', 'Rack', 'Shelf', 'Pallet', 'Floor', 'Zone', 'Aisle', 'Receiving Area', 'Dispatch Area', 'Quarantine', 'Staging Area'),
      ),
      may('zone', 'Zone'),
      may('aisle', 'Aisle'),
      may('rack', 'Rack'),
      may('shelf', 'Shelf'),
      may('maxWeight', 'Maximum weight', num),
    ],
    create: withLinks(post('/inventory/stock-locations'), [
      {
        field: 'warehouse',
        idKey: 'warehouseId',
        label: 'Warehouse',
        endpoint: '/inventory/warehouses',
        names: ['warehouseCode', 'warehouseName'],
      },
    ]),
  },
  machines: {
    noun: 'machines',
    fields: [
      need('machineCode', 'Machine code', { aliases: ['Code'], example: 'MC-014' }),
      need('machineName', 'Machine name', { aliases: ['Name'], example: 'Fibre laser 3 kW' }),
      may('category', 'Category'),
      may('manufacturer', 'Manufacturer'),
      may('model', 'Model'),
      may('serialNumber', 'Serial number'),
      may('capacity', 'Capacity'),
      may('power', 'Power'),
      may('purchaseDate', 'Purchased on', day),
      may('purchaseCost', 'Purchase cost', num),
    ],
    create: post('/common-masters/machines'),
  },
  tools: {
    noun: 'tools',
    fields: [
      need('code', 'Code', { example: 'TL-022' }),
      need('name', 'Name', { example: 'Bending die 88°' }),
      may('category', 'Category'),
      may('description', 'Description'),
    ],
    create: post('/common-masters/tools'),
  },
  'work-centers': {
    noun: 'work centers',
    fields: [
      need('code', 'Code', { example: 'WC-WELD' }),
      need('name', 'Name', { example: 'Welding' }),
      may('type', 'Type'),
      may('location', 'Location'),
      may('dailyCapacity', 'Daily capacity', num),
      may('efficiency', 'Efficiency %', num),
    ],
    create: post('/common-masters/work-centers'),
  },
  operations: {
    noun: 'operations',
    fields: [
      need('code', 'Code', { example: 'OP-WELD' }),
      need('name', 'Name', { example: 'Welding' }),
      need('workCenter', 'Work center', { example: 'WC-WELD' }),
      may('setupTime', 'Setup time (min)', num),
      may('runTime', 'Run time (min)', num),
      may('description', 'Description'),
    ],
    create: withLinks(post('/common-masters/operations'), [
      { field: 'workCenter', idKey: 'workCenterId', label: 'Work center', endpoint: '/common-masters/work-centers', names: ['code', 'name'] },
    ]),
  },
  'quality-parameters': {
    noun: 'quality parameters',
    fields: [
      need('code', 'Code', { example: 'QP-THK' }),
      need('name', 'Name', { example: 'Sheet thickness' }),
      may('unit', 'Unit', { example: 'mm' }),
      may('minValue', 'Minimum', num),
      may('maxValue', 'Maximum', num),
      may('targetValue', 'Target', num),
      may('description', 'Description'),
    ],
    create: post('/common-masters/quality-parameters'),
  },
  plants: {
    noun: 'plants',
    fields: [need('code', 'Code', { example: 'PL-02' }), need('name', 'Name', { example: 'Hosur plant' })],
    create: post('/common-masters/plants'),
  },
  branches: {
    noun: 'branches',
    fields: [need('name', 'Name', { aliases: ['Branch'], example: 'Chennai' }), may('address', 'Address')],
    create: post('/common-masters/branches'),
  },

  // ---- Kitchen products ----
  hardware: {
    noun: 'hardware items',
    fields: [
      need('code', 'Code', { example: 'HW-HNG-110' }),
      need('name', 'Name', { example: 'Soft-close hinge 110°' }),
      need('category', 'Category', { example: 'Hinges' }),
      may('subcategory', 'Subcategory'),
      may('brand', 'Brand'),
      may('priceMin', 'Lowest price', num),
      may('priceMax', 'Highest price', num),
      may('stock', 'Stock', num),
      may('reorderLevel', 'Reorder level', num),
      may('warranty', 'Warranty'),
    ],
    create: post('/common-masters/kitchen-hardware'),
  },
  'material-grades': {
    noun: 'material grades',
    fields: [
      need('code', 'Code', { example: 'MG-304' }),
      need('name', 'Name', { example: 'Stainless steel 304' }),
      need('category', 'Category', { example: 'Metal' }),
      need('grade', 'Grade', { example: '304' }),
      may('pricePerUnit', 'Price per unit', num),
      may('unit', 'Unit'),
      may('minOrderQuantity', 'Minimum order', num),
      may('leadTime', 'Lead time'),
      may('warranty', 'Warranty'),
    ],
    create: post('/common-masters/material-grades'),
  },
  'counter-materials': {
    noun: 'counter materials',
    fields: [
      need('code', 'Code', { example: 'CM-QTZ-01' }),
      need('name', 'Name', { example: 'Quartz, white' }),
      need('materialType', 'Material', { example: 'Quartz' }),
      may('category', 'Category'),
      may('pricePerSqFt', 'Price per sq ft', num),
      may('minimumOrderSqFt', 'Minimum order (sq ft)', num),
      may('leadTimeDays', 'Lead time (days)', num),
      may('supplier', 'Supplier'),
      may('origin', 'Origin'),
      may('warranty', 'Warranty'),
    ],
    create: post('/common-masters/counter-materials'),
  },
  finishes: {
    noun: 'finishes',
    fields: [
      need('code', 'Code', { example: 'FN-MAT-01' }),
      need('name', 'Name', { example: 'Matt laminate, grey' }),
      need('category', 'Category', { example: 'Laminate' }),
      may('subcategory', 'Subcategory'),
      may('pricePerUnit', 'Price per unit', num),
      may('warranty', 'Warranty'),
      may('maintenance', 'Care'),
    ],
    create: post('/common-masters/kitchen-finishes'),
  },
  appliances: {
    noun: 'appliances',
    fields: [
      need('code', 'Code', { example: 'AP-HOB-04' }),
      need('name', 'Name', { example: 'Four-burner hob' }),
      need('category', 'Category', { example: 'Cooking' }),
      may('brand', 'Brand'),
      may('model', 'Model'),
      may('price', 'Price', num),
      may('energyRating', 'Energy rating'),
      may('installationCost', 'Installation cost', num),
      may('warranty', 'Warranty'),
    ],
    create: post('/common-masters/kitchen-appliances'),
  },

  // ---- Places ----
  countries: master('countries', 'countries', [
    need('code', 'Code', { example: 'AE' }),
    need('name', 'Name', { example: 'United Arab Emirates' }),
    may('phoneCode', 'Phone code'),
  ]),
};
