import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { CommonMastersService } from './common-masters.service';
import { PrismaBodyPipe } from '../../common/validation/prisma-body.pipe';
import { companyOr } from '../../common/tenancy/tenant-context';

@Controller('common-masters')
export class CommonMastersController {
    constructor(private readonly commonMastersService: CommonMastersService) { }

    // ===========================
    // BULK CSV IMPORT
    // Generic endpoint: POST /common-masters/:entity/bulk
    // Body: { rows: Record<string,string>[], companyId?: string }
    // (also accepts a bare array body for convenience)
    // ===========================
    @Post(':entity/bulk')
    bulkImport(
        @Param('entity') entity: string,
        @Body() body: { rows?: Record<string, string>[]; companyId?: string } | Record<string, string>[],
        @Query('companyId') companyIdQuery?: string,
    ) {
        const rows = Array.isArray(body) ? body : (body?.rows ?? []);
        // The caller's company always wins; a body/query value only applies to
        // an unscoped system admin.
        const requested = Array.isArray(body) ? companyIdQuery : (body?.companyId ?? companyIdQuery);
        const companyId = companyOr(requested, '') || undefined;
        return this.commonMastersService.bulkCreate(entity, rows, companyId);
    }

    @Get('currencies')
    findAllCurrencies() {
        return this.commonMastersService.findAllCurrencies();
    }

    @Post('currencies')
    createCurrency(@Body(new PrismaBodyPipe('Currency')) data: { code: string; name: string; symbol?: string; decimalDigits?: number }) {
        return this.commonMastersService.createCurrency({
            code: data.code,
            name: data.name,
            symbol: data.symbol ?? data.code,
            decimalDigits: data.decimalDigits,
        });
    }

    @Put('currencies/:id')
    updateCurrency(@Param('id') id: string, @Body(new PrismaBodyPipe('Currency')) data: { code?: string; name?: string; symbol?: string; decimalDigits?: number; isActive?: boolean }) {
        return this.commonMastersService.updateCurrency(id, data);
    }

    @Delete('currencies/:id')
    deleteCurrency(@Param('id') id: string) {
        return this.commonMastersService.deleteCurrency(id);
    }

    @Post('countries')
    createCountry(@Body(new PrismaBodyPipe('Country')) data: { code: string; name: string; currency?: string; phoneCode?: string }) {
        return this.commonMastersService.createCountry(data);
    }

    @Put('countries/:id')
    updateCountry(@Param('id') id: string, @Body(new PrismaBodyPipe('Country')) data: { code?: string; name?: string; currency?: string; phoneCode?: string; isActive?: boolean }) {
        return this.commonMastersService.updateCountry(id, data);
    }

    @Delete('countries/:id')
    deleteCountry(@Param('id') id: string) {
        return this.commonMastersService.deleteCountry(id);
    }

    @Get('departments')
    findAllDepartments(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllDepartments(companyId);
    }

    @Post('departments')
    createDepartment(@Body(new PrismaBodyPipe('Department')) data: { name: string; companyId: string; branchId?: string }) {
        return this.commonMastersService.createDepartment(data);
    }

    @Put('departments/:id')
    updateDepartment(@Param('id') id: string, @Body(new PrismaBodyPipe('Department')) data: { name?: string; branchId?: string; isActive?: boolean }) {
        return this.commonMastersService.updateDepartment(id, data);
    }

    @Delete('departments/:id')
    deleteDepartment(@Param('id') id: string) {
        return this.commonMastersService.deleteDepartment(id);
    }

    @Get('designations')
    findAllDesignations(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllDesignations(companyId);
    }

    @Get('employees')
    findAllEmployees(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllEmployees(companyId);
    }

    @Get('shifts')
    findAllShifts(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllShifts(companyId);
    }

    @Get('holidays')
    findAllHolidays(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllHolidays(companyId);
    }

    @Post('holidays')
    createHoliday(@Body(new PrismaBodyPipe('Holiday')) data: { name: string; date: string; companyId: string; type?: string; description?: string }) {
        return this.commonMastersService.createHoliday({
            name: data.name,
            date: new Date(data.date),
            companyId: data.companyId,
            type: data.type,
            description: data.description,
        });
    }

    @Put('holidays/:id')
    updateHoliday(@Param('id') id: string, @Body(new PrismaBodyPipe('Holiday')) data: { name?: string; date?: string; type?: string; description?: string; isActive?: boolean }) {
        return this.commonMastersService.updateHoliday(id, {
            name: data.name,
            date: data.date ? new Date(data.date) : undefined,
            type: data.type,
            description: data.description,
            isActive: data.isActive,
        });
    }

    @Delete('holidays/:id')
    deleteHoliday(@Param('id') id: string) {
        return this.commonMastersService.deleteHoliday(id);
    }

    @Get('uoms')
    findAllUoms(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllUoms(companyId);
    }

    @Get('countries')
    findAllCountries() {
        return this.commonMastersService.findAllCountries();
    }

    @Get('states/:countryId')
    findStatesByCountry(@Param('countryId') countryId: string) {
        return this.commonMastersService.findStatesByCountry(countryId);
    }

    @Get('cities/:stateId')
    findCitiesByState(@Param('stateId') stateId: string) {
        return this.commonMastersService.findCitiesByState(stateId);
    }

    // List-all variants (no parent filter) for the state/city master pages.
    // Distinct path so it does not collide with states/:countryId.
    @Get('states-all')
    findAllStates() {
        return this.commonMastersService.findAllStates();
    }

    @Get('cities-all')
    findAllCities() {
        return this.commonMastersService.findAllCities();
    }

    @Get('grades')
    findAllHrGrades(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllHrGrades(companyId);
    }

    @Get('territories')
    findAllTerritories(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllTerritories(companyId);
    }

    @Get('cost-centers')
    findAllCostCenters(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllCostCenters(companyId);
    }

    @Get('plants')
    findAllPlants(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllPlants(companyId);
    }

    @Get('warehouses')
    findAllWarehouses(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllWarehouses(companyId);
    }

    @Get('exchange-rates')
    findAllExchangeRates(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllExchangeRates(companyId);
    }

    @Get('brands')
    findAllBrands(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllBrands(companyId);
    }

    @Get('hsn-sacs')
    findAllHsnSacs(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllHsnSacs(companyId);
    }

    @Get('item-categories')
    findAllItemCategories(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllItemCategories(companyId);
    }

    @Get('item-groups')
    findAllItemGroups(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllItemGroups(companyId);
    }

    @Get('items')
    findAllItems(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllItems(companyId);
    }

    @Get('customer-categories')
    findAllCustomerCategories(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllCustomerCategories(companyId);
    }

    @Get('customers')
    findAllCustomers(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllCustomers(companyId);
    }

    @Get('vendor-categories')
    findAllVendorCategories(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllVendorCategories(companyId);
    }

    @Get('vendors')
    findAllVendors(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllVendors(companyId);
    }

    // --- Financial Masters ---
    @Get('accounts')
    findAllAccounts(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllAccounts(companyId);
    }

    @Get('bank-accounts')
    findAllBankAccounts(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllBankAccounts(companyId);
    }

    @Get('taxes')
    findAllTaxes(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllTaxes(companyId);
    }

    @Get('payment-terms')
    findAllPaymentTerms(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllPaymentTerms(companyId);
    }

    @Get('price-lists')
    findAllPriceLists(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllPriceLists(companyId);
    }

    // --- Manufacturing Masters ---
    @Get('machines')
    findAllMachines(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllMachines(companyId);
    }

    @Get('work-centers')
    findAllWorkCenters(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllWorkCenters(companyId);
    }

    @Get('operations')
    findAllOperations(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllOperations(companyId);
    }

    @Get('routings')
    findAllRoutings(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllRoutings(companyId);
    }

    @Get('tools')
    findAllTools(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllTools(companyId);
    }

    @Get('quality-parameters')
    findAllQualityParameters(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllQualityParameters(companyId);
    }

    @Get('skills')
    findAllSkills(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllSkills(companyId);
    }

    @Get('batches')
    findAllBatches(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllBatches(companyId);
    }

    // --- Kitchen Manufacturing Masters ---
    @Get('cabinet-types')
    findAllCabinetTypes(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllCabinetTypes(companyId);
    }

    @Get('kitchen-hardware')
    findAllKitchenHardware(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllKitchenHardware(companyId);
    }

    @Get('kitchen-finishes')
    findAllKitchenFinishes(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllKitchenFinishes(companyId);
    }

    @Get('material-grades')
    findAllMaterialGrades(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllMaterialGrades(companyId);
    }

    @Get('kitchen-layouts')
    findAllKitchenLayouts(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllKitchenLayouts(companyId);
    }

    @Get('installation-types')
    findAllInstallationTypes(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllInstallationTypes(companyId);
    }

    @Get('kitchen-appliances')
    findAllKitchenAppliances(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllKitchenAppliances(companyId);
    }

    // --- System Masters ---
    @Get('users')
    findAllUsers(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllUsers(companyId);
    }

    @Get('roles')
    findAllRoles(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllRoles(companyId);
    }

    @Get('document-types')
    findAllDocumentTypes(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllDocumentTypes(companyId);
    }

    @Get('number-series')
    findAllNumberSeries(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllNumberSeries(companyId);
    }

    // ===========================
    // DESIGNATION CRUD
    // ===========================
    @Post('designations')
    createDesignation(@Body(new PrismaBodyPipe('Designation')) data: { code: string; name: string; level?: number; grade?: string; companyId: string }) {
        return this.commonMastersService.createDesignation(data);
    }

    @Put('designations/:id')
    updateDesignation(@Param('id') id: string, @Body(new PrismaBodyPipe('Designation')) data: { code?: string; name?: string; level?: number; grade?: string; isActive?: boolean }) {
        return this.commonMastersService.updateDesignation(id, data);
    }

    @Delete('designations/:id')
    deleteDesignation(@Param('id') id: string) {
        return this.commonMastersService.deleteDesignation(id);
    }

    // ===========================
    // COST CENTER CRUD
    // ===========================
    @Post('cost-centers')
    createCostCenter(@Body(new PrismaBodyPipe('CostCenter')) data: { code: string; name: string; companyId: string }) {
        return this.commonMastersService.createCostCenter(data);
    }

    @Put('cost-centers/:id')
    updateCostCenter(@Param('id') id: string, @Body(new PrismaBodyPipe('CostCenter')) data: { code?: string; name?: string; isActive?: boolean }) {
        return this.commonMastersService.updateCostCenter(id, data);
    }

    @Delete('cost-centers/:id')
    deleteCostCenter(@Param('id') id: string) {
        return this.commonMastersService.deleteCostCenter(id);
    }

    // ===========================
    // PLANT CRUD
    // ===========================
    @Post('plants')
    createPlant(@Body(new PrismaBodyPipe('Plant')) data: { code: string; name: string; companyId: string; branchId?: string }) {
        return this.commonMastersService.createPlant(data);
    }

    @Put('plants/:id')
    updatePlant(@Param('id') id: string, @Body(new PrismaBodyPipe('Plant')) data: { code?: string; name?: string; branchId?: string; isActive?: boolean }) {
        return this.commonMastersService.updatePlant(id, data);
    }

    @Delete('plants/:id')
    deletePlant(@Param('id') id: string) {
        return this.commonMastersService.deletePlant(id);
    }

    // ===========================
    // WAREHOUSE CRUD
    // ===========================
    @Post('warehouses')
    createWarehouse(@Body() data: { code: string; name: string; companyId: string; branchId?: string; address?: string }) {
        return this.commonMastersService.createWarehouse(data);
    }

    @Put('warehouses/:id')
    updateWarehouse(@Param('id') id: string, @Body() data: { code?: string; name?: string; branchId?: string; address?: string; isActive?: boolean }) {
        return this.commonMastersService.updateWarehouse(id, data);
    }

    @Delete('warehouses/:id')
    deleteWarehouse(@Param('id') id: string) {
        return this.commonMastersService.deleteWarehouse(id);
    }

    // ===========================
    // UOM CRUD
    // ===========================
    @Post('uoms')
    createUom(@Body(new PrismaBodyPipe('Uom')) data: { code: string; name: string; companyId: string }) {
        return this.commonMastersService.createUom(data);
    }

    @Put('uoms/:id')
    updateUom(@Param('id') id: string, @Body(new PrismaBodyPipe('Uom')) data: { code?: string; name?: string; isActive?: boolean }) {
        return this.commonMastersService.updateUom(id, data);
    }

    @Delete('uoms/:id')
    deleteUom(@Param('id') id: string) {
        return this.commonMastersService.deleteUom(id);
    }

    // ===========================
    // UOM CONVERSION CRUD
    // ===========================
    @Get('uom-conversions')
    findAllUomConversions(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllUomConversions(companyId);
    }

    @Post('uom-conversions')
    createUomConversion(@Body(new PrismaBodyPipe('UomConversion')) data: { fromUomId: string; toUomId: string; factor: number; companyId: string }) {
        return this.commonMastersService.createUomConversion(data);
    }

    @Put('uom-conversions/:id')
    updateUomConversion(@Param('id') id: string, @Body(new PrismaBodyPipe('UomConversion')) data: { factor?: number }) {
        return this.commonMastersService.updateUomConversion(id, data);
    }

    @Delete('uom-conversions/:id')
    deleteUomConversion(@Param('id') id: string) {
        return this.commonMastersService.deleteUomConversion(id);
    }

    // ===========================
    // ITEM CATEGORY CRUD
    // ===========================
    @Post('item-categories')
    createItemCategory(@Body(new PrismaBodyPipe('ItemCategory')) data: { name: string; companyId: string }) {
        return this.commonMastersService.createItemCategory(data);
    }

    @Put('item-categories/:id')
    updateItemCategory(@Param('id') id: string, @Body(new PrismaBodyPipe('ItemCategory')) data: { name?: string; isActive?: boolean }) {
        return this.commonMastersService.updateItemCategory(id, data);
    }

    @Delete('item-categories/:id')
    deleteItemCategory(@Param('id') id: string) {
        return this.commonMastersService.deleteItemCategory(id);
    }

    // ===========================
    // ITEM GROUP CRUD
    // ===========================
    @Post('item-groups')
    createItemGroup(@Body(new PrismaBodyPipe('ItemGroup')) data: { name: string; categoryId: string; companyId: string }) {
        return this.commonMastersService.createItemGroup(data);
    }

    @Put('item-groups/:id')
    updateItemGroup(@Param('id') id: string, @Body(new PrismaBodyPipe('ItemGroup')) data: { name?: string; categoryId?: string; isActive?: boolean }) {
        return this.commonMastersService.updateItemGroup(id, data);
    }

    @Delete('item-groups/:id')
    deleteItemGroup(@Param('id') id: string) {
        return this.commonMastersService.deleteItemGroup(id);
    }

    // ===========================
    // BRAND CRUD
    // ===========================
    @Post('brands')
    createBrand(@Body(new PrismaBodyPipe('Brand')) data: { name: string; companyId: string }) {
        return this.commonMastersService.createBrand(data);
    }

    @Put('brands/:id')
    updateBrand(@Param('id') id: string, @Body(new PrismaBodyPipe('Brand')) data: { name?: string; isActive?: boolean }) {
        return this.commonMastersService.updateBrand(id, data);
    }

    @Delete('brands/:id')
    deleteBrand(@Param('id') id: string) {
        return this.commonMastersService.deleteBrand(id);
    }

    // ===========================
    // HSN/SAC CRUD
    // ===========================
    @Post('hsn-sacs')
    createHsnSac(@Body(new PrismaBodyPipe('HsnSac')) data: { code: string; description?: string; gstPercentage?: number; companyId: string }) {
        return this.commonMastersService.createHsnSac(data);
    }

    @Put('hsn-sacs/:id')
    updateHsnSac(@Param('id') id: string, @Body(new PrismaBodyPipe('HsnSac')) data: { code?: string; description?: string; gstPercentage?: number; isActive?: boolean }) {
        return this.commonMastersService.updateHsnSac(id, data);
    }

    @Delete('hsn-sacs/:id')
    deleteHsnSac(@Param('id') id: string) {
        return this.commonMastersService.deleteHsnSac(id);
    }

    // ===========================
    // ITEM CRUD
    // ===========================
    @Post('items')
    createItem(@Body(new PrismaBodyPipe('Item')) data: any) {
        return this.commonMastersService.createItem(data);
    }

    @Put('items/:id')
    updateItem(@Param('id') id: string, @Body(new PrismaBodyPipe('Item')) data: any) {
        return this.commonMastersService.updateItem(id, data);
    }

    @Delete('items/:id')
    deleteItem(@Param('id') id: string) {
        return this.commonMastersService.deleteItem(id);
    }

    // ===========================
    // CUSTOMER CATEGORY CRUD
    // ===========================
    @Post('customer-categories')
    createCustomerCategory(@Body(new PrismaBodyPipe('CustomerCategory')) data: any) {
        return this.commonMastersService.createCustomerCategory(data);
    }

    @Put('customer-categories/:id')
    updateCustomerCategory(@Param('id') id: string, @Body(new PrismaBodyPipe('CustomerCategory')) data: any) {
        return this.commonMastersService.updateCustomerCategory(id, data);
    }

    @Delete('customer-categories/:id')
    deleteCustomerCategory(@Param('id') id: string) {
        return this.commonMastersService.deleteCustomerCategory(id);
    }

    // ===========================
    // CUSTOMER CRUD
    // ===========================
    @Post('customers')
    createCustomer(@Body(new PrismaBodyPipe('Customer')) data: any) {
        return this.commonMastersService.createCustomer(data);
    }

    @Put('customers/:id')
    updateCustomer(@Param('id') id: string, @Body(new PrismaBodyPipe('Customer')) data: any) {
        return this.commonMastersService.updateCustomer(id, data);
    }

    @Delete('customers/:id')
    deleteCustomer(@Param('id') id: string) {
        return this.commonMastersService.deleteCustomer(id);
    }

    // ===========================
    // VENDOR CATEGORY CRUD
    // ===========================
    @Post('vendor-categories')
    createVendorCategory(@Body(new PrismaBodyPipe('VendorCategory')) data: { name: string; description?: string; companyId: string }) {
        return this.commonMastersService.createVendorCategory(data);
    }

    @Put('vendor-categories/:id')
    updateVendorCategory(@Param('id') id: string, @Body(new PrismaBodyPipe('VendorCategory')) data: { name?: string; description?: string; isActive?: boolean }) {
        return this.commonMastersService.updateVendorCategory(id, data);
    }

    @Delete('vendor-categories/:id')
    deleteVendorCategory(@Param('id') id: string) {
        return this.commonMastersService.deleteVendorCategory(id);
    }

    // ===========================
    // VENDOR CRUD
    // ===========================
    @Post('vendors')
    createVendor(@Body(new PrismaBodyPipe('Vendor')) data: any) {
        return this.commonMastersService.createVendor(data);
    }

    @Put('vendors/:id')
    updateVendor(@Param('id') id: string, @Body(new PrismaBodyPipe('Vendor')) data: any) {
        return this.commonMastersService.updateVendor(id, data);
    }

    @Delete('vendors/:id')
    deleteVendor(@Param('id') id: string) {
        return this.commonMastersService.deleteVendor(id);
    }

    // ===========================
    // TAX CRUD
    // ===========================
    @Post('taxes')
    createTax(@Body(new PrismaBodyPipe('Tax')) data: any) {
        return this.commonMastersService.createTax(data);
    }

    @Put('taxes/:id')
    updateTax(@Param('id') id: string, @Body(new PrismaBodyPipe('Tax')) data: any) {
        return this.commonMastersService.updateTax(id, data);
    }

    @Delete('taxes/:id')
    deleteTax(@Param('id') id: string) {
        return this.commonMastersService.deleteTax(id);
    }

    // ===========================
    // PAYMENT TERMS CRUD
    // ===========================
    @Post('payment-terms')
    createPaymentTerm(@Body(new PrismaBodyPipe('PaymentTerm')) data: any) {
        return this.commonMastersService.createPaymentTerm(data);
    }

    @Put('payment-terms/:id')
    updatePaymentTerm(@Param('id') id: string, @Body(new PrismaBodyPipe('PaymentTerm')) data: any) {
        return this.commonMastersService.updatePaymentTerm(id, data);
    }

    @Delete('payment-terms/:id')
    deletePaymentTerm(@Param('id') id: string) {
        return this.commonMastersService.deletePaymentTerm(id);
    }

    // ===========================
    // EMPLOYEE CRUD
    // ===========================
    @Post('employees')
    createEmployee(@Body(new PrismaBodyPipe('Employee')) data: any) {
        return this.commonMastersService.createEmployee(data);
    }

    @Put('employees/:id')
    updateEmployee(@Param('id') id: string, @Body(new PrismaBodyPipe('Employee')) data: any) {
        return this.commonMastersService.updateEmployee(id, data);
    }

    @Delete('employees/:id')
    deleteEmployee(@Param('id') id: string) {
        return this.commonMastersService.deleteEmployee(id);
    }

    // ===========================
    // SHIFT CRUD
    // ===========================
    @Post('shifts')
    createShift(@Body(new PrismaBodyPipe('Shift')) data: { code: string; name: string; companyId: string; startTime?: string | Date; endTime?: string | Date }) {
        return this.commonMastersService.createShift(data);
    }

    @Put('shifts/:id')
    updateShift(@Param('id') id: string, @Body(new PrismaBodyPipe('Shift')) data: { code?: string; name?: string; startTime?: string | Date; endTime?: string | Date; isActive?: boolean }) {
        return this.commonMastersService.updateShift(id, data);
    }

    @Delete('shifts/:id')
    deleteShift(@Param('id') id: string) {
        return this.commonMastersService.deleteShift(id);
    }

    // ===========================
    // MACHINE CRUD
    // ===========================
    @Post('machines')
    createMachine(@Body(new PrismaBodyPipe('Machine')) data: any) {
        return this.commonMastersService.createMachine(data);
    }

    @Put('machines/:id')
    updateMachine(@Param('id') id: string, @Body(new PrismaBodyPipe('Machine')) data: any) {
        return this.commonMastersService.updateMachine(id, data);
    }

    @Delete('machines/:id')
    deleteMachine(@Param('id') id: string) {
        return this.commonMastersService.deleteMachine(id);
    }

    // ===========================
    // WORK CENTER CRUD
    // ===========================
    @Post('work-centers')
    createWorkCenter(@Body(new PrismaBodyPipe('WorkCenter')) data: any) {
        return this.commonMastersService.createWorkCenter(data);
    }

    @Put('work-centers/:id')
    updateWorkCenter(@Param('id') id: string, @Body(new PrismaBodyPipe('WorkCenter')) data: any) {
        return this.commonMastersService.updateWorkCenter(id, data);
    }

    @Delete('work-centers/:id')
    deleteWorkCenter(@Param('id') id: string) {
        return this.commonMastersService.deleteWorkCenter(id);
    }

    // ===========================
    // OPERATION CRUD
    // ===========================
    @Post('operations')
    createOperation(@Body(new PrismaBodyPipe('Operation')) data: any) {
        return this.commonMastersService.createOperation(data);
    }

    @Put('operations/:id')
    updateOperation(@Param('id') id: string, @Body(new PrismaBodyPipe('Operation')) data: any) {
        return this.commonMastersService.updateOperation(id, data);
    }

    @Delete('operations/:id')
    deleteOperation(@Param('id') id: string) {
        return this.commonMastersService.deleteOperation(id);
    }

    // ===========================
    // TOOL CRUD
    // ===========================
    @Post('tools')
    createTool(@Body(new PrismaBodyPipe('Tool')) data: { code: string; name: string; companyId: string; description?: string; category?: string }) {
        return this.commonMastersService.createTool(data);
    }

    @Put('tools/:id')
    updateTool(@Param('id') id: string, @Body(new PrismaBodyPipe('Tool')) data: { code?: string; name?: string; description?: string; category?: string; status?: string; isActive?: boolean }) {
        return this.commonMastersService.updateTool(id, data);
    }

    @Delete('tools/:id')
    deleteTool(@Param('id') id: string) {
        return this.commonMastersService.deleteTool(id);
    }

    // ===========================
    // QUALITY PARAMETER CRUD
    // ===========================
    @Post('quality-parameters')
    createQualityParameter(@Body(new PrismaBodyPipe('QualityParameter')) data: any) {
        return this.commonMastersService.createQualityParameter(data);
    }

    @Put('quality-parameters/:id')
    updateQualityParameter(@Param('id') id: string, @Body(new PrismaBodyPipe('QualityParameter')) data: any) {
        return this.commonMastersService.updateQualityParameter(id, data);
    }

    @Delete('quality-parameters/:id')
    deleteQualityParameter(@Param('id') id: string) {
        return this.commonMastersService.deleteQualityParameter(id);
    }

    // ===========================
    // TERRITORY CRUD
    // ===========================
    @Post('territories')
    createTerritory(@Body(new PrismaBodyPipe('Territory')) data: { code: string; name: string; companyId: string }) {
        return this.commonMastersService.createTerritory(data);
    }

    @Put('territories/:id')
    updateTerritory(@Param('id') id: string, @Body(new PrismaBodyPipe('Territory')) data: { code?: string; name?: string; isActive?: boolean }) {
        return this.commonMastersService.updateTerritory(id, data);
    }

    @Delete('territories/:id')
    deleteTerritory(@Param('id') id: string) {
        return this.commonMastersService.deleteTerritory(id);
    }

    // ===========================
    // STATE CRUD
    // ===========================
    @Post('states')
    createState(@Body(new PrismaBodyPipe('State')) data: { code: string; name: string; countryId: string }) {
        return this.commonMastersService.createState(data);
    }

    @Put('states/:id')
    updateState(@Param('id') id: string, @Body(new PrismaBodyPipe('State')) data: { code?: string; name?: string; countryId?: string; isActive?: boolean }) {
        return this.commonMastersService.updateState(id, data);
    }

    @Delete('states/:id')
    deleteState(@Param('id') id: string) {
        return this.commonMastersService.deleteState(id);
    }

    // ===========================
    // CITY CRUD
    // ===========================
    @Post('cities')
    createCity(@Body(new PrismaBodyPipe('City')) data: { name: string; stateId: string; pincode?: string }) {
        return this.commonMastersService.createCity(data);
    }

    @Put('cities/:id')
    updateCity(@Param('id') id: string, @Body(new PrismaBodyPipe('City')) data: { name?: string; stateId?: string; pincode?: string; isActive?: boolean }) {
        return this.commonMastersService.updateCity(id, data);
    }

    @Delete('cities/:id')
    deleteCity(@Param('id') id: string) {
        return this.commonMastersService.deleteCity(id);
    }

    // ===========================
    // HR GRADE CRUD
    // ===========================
    @Post('grades')
    createHrGrade(@Body(new PrismaBodyPipe('HrGrade')) data: {
        gradeCode: string;
        gradeName: string;
        companyId: string;
        level?: number;
        category?: string;
        minSalary?: number;
        maxSalary?: number;
        currency?: string;
        benefits?: any;
        leaveEntitlement?: any;
        perks?: string[];
        probationPeriod?: number;
        noticePeriod?: number;
        appraisalCycle?: string;
        eligibleDesignations?: string[];
        description?: string;
    }) {
        return this.commonMastersService.createHrGrade(data);
    }

    @Put('grades/:id')
    updateHrGrade(@Param('id') id: string, @Body(new PrismaBodyPipe('HrGrade')) data: any) {
        return this.commonMastersService.updateHrGrade(id, data);
    }

    @Delete('grades/:id')
    deleteHrGrade(@Param('id') id: string) {
        return this.commonMastersService.deleteHrGrade(id);
    }

    // ===========================
    // BRANCH CRUD
    // ===========================
    @Get('branches')
    findAllBranches(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllBranches(companyId);
    }

    @Get('branches/:id')
    findBranchById(@Param('id') id: string) {
        return this.commonMastersService.findBranchById(id);
    }

    @Post('branches')
    createBranch(@Body(new PrismaBodyPipe('Branch')) data: any) {
        return this.commonMastersService.createBranch(data);
    }

    @Put('branches/:id')
    updateBranch(@Param('id') id: string, @Body(new PrismaBodyPipe('Branch')) data: any) {
        return this.commonMastersService.updateBranch(id, data);
    }

    @Delete('branches/:id')
    deleteBranch(@Param('id') id: string) {
        return this.commonMastersService.deleteBranch(id);
    }

    // ===========================
    // BARCODE CRUD
    // ===========================
    @Get('barcodes')
    findAllBarcodes(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllBarcodes(companyId);
    }

    @Post('barcodes')
    createBarcode(@Body() data: any) {
        return this.commonMastersService.createBarcode(data);
    }

    @Put('barcodes/:id')
    updateBarcode(@Param('id') id: string, @Body() data: any) {
        return this.commonMastersService.updateBarcode(id, data);
    }

    @Delete('barcodes/:id')
    deleteBarcode(@Param('id') id: string) {
        return this.commonMastersService.deleteBarcode(id);
    }

    // ===========================
    // COUNTER MATERIAL CRUD
    // ===========================
    @Get('counter-materials')
    findAllCounterMaterials(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllCounterMaterials(companyId);
    }

    @Post('counter-materials')
    createCounterMaterial(@Body(new PrismaBodyPipe('CounterMaterial')) data: any) {
        return this.commonMastersService.createCounterMaterial(data);
    }

    @Put('counter-materials/:id')
    updateCounterMaterial(@Param('id') id: string, @Body(new PrismaBodyPipe('CounterMaterial')) data: any) {
        return this.commonMastersService.updateCounterMaterial(id, data);
    }

    @Delete('counter-materials/:id')
    deleteCounterMaterial(@Param('id') id: string) {
        return this.commonMastersService.deleteCounterMaterial(id);
    }

    // ===========================
    // LOCATION CRUD
    // ===========================
    @Get('locations')
    findAllLocations(@Query('companyId') companyId: string) {
        return this.commonMastersService.findAllLocations(companyId);
    }

    @Get('locations/:id')
    findLocationById(@Param('id') id: string) {
        return this.commonMastersService.findLocationById(id);
    }

    @Post('locations')
    createLocation(@Body(new PrismaBodyPipe('Location')) data: any) {
        return this.commonMastersService.createLocation(data);
    }

    @Put('locations/:id')
    updateLocation(@Param('id') id: string, @Body(new PrismaBodyPipe('Location')) data: any) {
        return this.commonMastersService.updateLocation(id, data);
    }

    @Delete('locations/:id')
    deleteLocation(@Param('id') id: string) {
        return this.commonMastersService.deleteLocation(id);
    }

    // ===========================
    // MANUFACTURING MASTERS — WRITE
    // ===========================

    @Post('skills')
    createSkill(@Body(new PrismaBodyPipe('Skill')) data: any) { return this.commonMastersService.createSkill(data); }
    @Put('skills/:id')
    updateSkill(@Param('id') id: string, @Body(new PrismaBodyPipe('Skill')) data: any) { return this.commonMastersService.updateSkill(id, data); }
    @Delete('skills/:id')
    deleteSkill(@Param('id') id: string) { return this.commonMastersService.deleteSkill(id); }

    @Post('batches')
    createBatch(@Body(new PrismaBodyPipe('Batch')) data: any) { return this.commonMastersService.createBatch(data); }
    @Put('batches/:id')
    updateBatch(@Param('id') id: string, @Body(new PrismaBodyPipe('Batch')) data: any) { return this.commonMastersService.updateBatch(id, data); }
    @Delete('batches/:id')
    deleteBatch(@Param('id') id: string) { return this.commonMastersService.deleteBatch(id); }

    @Post('routings')
    createRouting(@Body(new PrismaBodyPipe('Routing')) data: any) { return this.commonMastersService.createRouting(data); }
    @Put('routings/:id')
    updateRouting(@Param('id') id: string, @Body(new PrismaBodyPipe('Routing')) data: any) { return this.commonMastersService.updateRouting(id, data); }
    @Delete('routings/:id')
    deleteRouting(@Param('id') id: string) { return this.commonMastersService.deleteRouting(id); }

    // ===========================
    // KITCHEN MANUFACTURING MASTERS — WRITE
    // ===========================

    @Post('cabinet-types')
    createCabinetType(@Body(new PrismaBodyPipe('CabinetType')) data: any) { return this.commonMastersService.createCabinetType(data); }
    @Put('cabinet-types/:id')
    updateCabinetType(@Param('id') id: string, @Body(new PrismaBodyPipe('CabinetType')) data: any) { return this.commonMastersService.updateCabinetType(id, data); }
    @Delete('cabinet-types/:id')
    deleteCabinetType(@Param('id') id: string) { return this.commonMastersService.deleteCabinetType(id); }

    @Post('kitchen-hardware')
    createKitchenHardware(@Body(new PrismaBodyPipe('KitchenHardware')) data: any) { return this.commonMastersService.createKitchenHardware(data); }
    @Put('kitchen-hardware/:id')
    updateKitchenHardware(@Param('id') id: string, @Body(new PrismaBodyPipe('KitchenHardware')) data: any) { return this.commonMastersService.updateKitchenHardware(id, data); }
    @Delete('kitchen-hardware/:id')
    deleteKitchenHardware(@Param('id') id: string) { return this.commonMastersService.deleteKitchenHardware(id); }

    @Post('kitchen-finishes')
    createKitchenFinish(@Body(new PrismaBodyPipe('KitchenFinish')) data: any) { return this.commonMastersService.createKitchenFinish(data); }
    @Put('kitchen-finishes/:id')
    updateKitchenFinish(@Param('id') id: string, @Body(new PrismaBodyPipe('KitchenFinish')) data: any) { return this.commonMastersService.updateKitchenFinish(id, data); }
    @Delete('kitchen-finishes/:id')
    deleteKitchenFinish(@Param('id') id: string) { return this.commonMastersService.deleteKitchenFinish(id); }

    @Post('material-grades')
    createMaterialGrade(@Body(new PrismaBodyPipe('MaterialGrade')) data: any) { return this.commonMastersService.createMaterialGrade(data); }
    @Put('material-grades/:id')
    updateMaterialGrade(@Param('id') id: string, @Body(new PrismaBodyPipe('MaterialGrade')) data: any) { return this.commonMastersService.updateMaterialGrade(id, data); }
    @Delete('material-grades/:id')
    deleteMaterialGrade(@Param('id') id: string) { return this.commonMastersService.deleteMaterialGrade(id); }

    @Post('kitchen-layouts')
    createKitchenLayout(@Body(new PrismaBodyPipe('KitchenLayout')) data: any) { return this.commonMastersService.createKitchenLayout(data); }
    @Put('kitchen-layouts/:id')
    updateKitchenLayout(@Param('id') id: string, @Body(new PrismaBodyPipe('KitchenLayout')) data: any) { return this.commonMastersService.updateKitchenLayout(id, data); }
    @Delete('kitchen-layouts/:id')
    deleteKitchenLayout(@Param('id') id: string) { return this.commonMastersService.deleteKitchenLayout(id); }

    @Post('installation-types')
    createInstallationType(@Body(new PrismaBodyPipe('InstallationType')) data: any) { return this.commonMastersService.createInstallationType(data); }
    @Put('installation-types/:id')
    updateInstallationType(@Param('id') id: string, @Body(new PrismaBodyPipe('InstallationType')) data: any) { return this.commonMastersService.updateInstallationType(id, data); }
    @Delete('installation-types/:id')
    deleteInstallationType(@Param('id') id: string) { return this.commonMastersService.deleteInstallationType(id); }

    @Post('kitchen-appliances')
    createKitchenAppliance(@Body(new PrismaBodyPipe('KitchenAppliance')) data: any) { return this.commonMastersService.createKitchenAppliance(data); }
    @Put('kitchen-appliances/:id')
    updateKitchenAppliance(@Param('id') id: string, @Body(new PrismaBodyPipe('KitchenAppliance')) data: any) { return this.commonMastersService.updateKitchenAppliance(id, data); }
    @Delete('kitchen-appliances/:id')
    deleteKitchenAppliance(@Param('id') id: string) { return this.commonMastersService.deleteKitchenAppliance(id); }

    // ===========================
    // FINANCIAL MASTERS — WRITE
    // ===========================

    @Post('exchange-rates')
    createExchangeRate(@Body(new PrismaBodyPipe('ExchangeRate')) data: any) { return this.commonMastersService.createExchangeRate(data); }
    @Put('exchange-rates/:id')
    updateExchangeRate(@Param('id') id: string, @Body(new PrismaBodyPipe('ExchangeRate')) data: any) { return this.commonMastersService.updateExchangeRate(id, data); }
    @Delete('exchange-rates/:id')
    deleteExchangeRate(@Param('id') id: string) { return this.commonMastersService.deleteExchangeRate(id); }

    @Post('bank-accounts')
    createBankAccount(@Body(new PrismaBodyPipe('BankAccount')) data: any) { return this.commonMastersService.createBankAccount(data); }
    @Put('bank-accounts/:id')
    updateBankAccount(@Param('id') id: string, @Body(new PrismaBodyPipe('BankAccount')) data: any) { return this.commonMastersService.updateBankAccount(id, data); }
    @Delete('bank-accounts/:id')
    deleteBankAccount(@Param('id') id: string) { return this.commonMastersService.deleteBankAccount(id); }

    @Post('price-lists')
    createPriceList(@Body(new PrismaBodyPipe('PriceList')) data: any) { return this.commonMastersService.createPriceList(data); }
    @Put('price-lists/:id')
    updatePriceList(@Param('id') id: string, @Body(new PrismaBodyPipe('PriceList')) data: any) { return this.commonMastersService.updatePriceList(id, data); }
    @Delete('price-lists/:id')
    deletePriceList(@Param('id') id: string) { return this.commonMastersService.deletePriceList(id); }

    // ===========================
    // SYSTEM MASTERS — WRITE
    // ===========================

    @Post('document-types')
    createDocumentType(@Body(new PrismaBodyPipe('DocumentType')) data: any) { return this.commonMastersService.createDocumentType(data); }
    @Put('document-types/:id')
    updateDocumentType(@Param('id') id: string, @Body(new PrismaBodyPipe('DocumentType')) data: any) { return this.commonMastersService.updateDocumentType(id, data); }
    @Delete('document-types/:id')
    deleteDocumentType(@Param('id') id: string) { return this.commonMastersService.deleteDocumentType(id); }

    @Post('number-series')
    createNumberSeries(@Body(new PrismaBodyPipe('NumberSeries')) data: any) { return this.commonMastersService.createNumberSeries(data); }
    @Put('number-series/:id')
    updateNumberSeries(@Param('id') id: string, @Body(new PrismaBodyPipe('NumberSeries')) data: any) { return this.commonMastersService.updateNumberSeries(id, data); }
    @Delete('number-series/:id')
    deleteNumberSeries(@Param('id') id: string) { return this.commonMastersService.deleteNumberSeries(id); }

}
