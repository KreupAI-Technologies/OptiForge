import { apiClient } from './api/client';

// ============================================================================
// Interfaces
// ============================================================================

export interface Vehicle {
    id: string;
    vehicleNumber: string;
    vehicleType: 'Truck' | 'Van' | 'Mini Truck' | 'Container' | 'Pickup';
    make: string;
    model: string;
    year: number;
    capacity: number;
    capacityUnit: 'KG' | 'Tons';
    volumeCapacity?: number;
    fuelType: 'Diesel' | 'Petrol' | 'CNG' | 'Electric';
    currentMileage: number;
    lastServiceDate?: string;
    nextServiceDue?: string;
    insuranceExpiry: string;
    fitnessExpiry: string;
    permitExpiry: string;
    status: 'Available' | 'In Transit' | 'Under Maintenance' | 'Out of Service';
    currentLocation?: string;
    assignedDriverId?: string;
    assignedDriverName?: string;
    gpsEnabled: boolean;
    gpsDeviceId?: string;
    notes?: string;
    createdAt: string;
    updatedAt: string;
}

/** Licence classes accepted by the backend (LicenseType enum values). */
export const DRIVER_LICENSE_TYPES = [
    'Light Motor Vehicle (LMV)',
    'Heavy Motor Vehicle (HMV)',
    'Heavy Goods Motor Vehicle (HGMV)',
    'Heavy Passenger Motor Vehicle (HPMV)',
    'Motorcycle With Gear (MCWG)',
    'Motorcycle Without Gear (MCWOG)',
] as const;

export const DRIVER_STATUSES = ['Active', 'Inactive', 'On Trip', 'On Leave', 'Suspended', 'Terminated'] as const;

/** A row of logistics_drivers as GET /logistics/drivers returns it. */
export interface Driver {
    id: string;
    driverCode: string;
    employeeId?: string | null;
    firstName: string;
    middleName?: string | null;
    lastName: string;
    fullName: string;
    status: (typeof DRIVER_STATUSES)[number];
    dateOfBirth: string;
    gender: string;
    bloodGroup?: string | null;
    email: string;
    mobileNumber: string;
    alternateNumber?: string | null;
    currentAddress: string;
    city?: string | null;
    state?: string | null;
    postalCode?: string | null;
    licenseNumber: string;
    licenseType: (typeof DRIVER_LICENSE_TYPES)[number];
    licenseIssueDate: string;
    licenseExpiryDate: string;
    joiningDate: string;
    transportCompanyId?: string | null;
    employmentType?: string | null;
    currentVehicleNumber?: string | null;
    experienceYears: number;
    totalTrips: number;
    performanceRating?: number | string | null;
    safetyRating?: number | string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
    notes?: string | null;
    isAvailable: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface CreateVehicleDto {
    vehicleNumber: string;
    vehicleType: Vehicle['vehicleType'];
    make: string;
    model: string;
    year: number;
    capacity: number;
    capacityUnit: 'KG' | 'Tons';
    volumeCapacity?: number;
    fuelType: Vehicle['fuelType'];
    currentMileage: number;
    insuranceExpiry: string;
    fitnessExpiry: string;
    permitExpiry: string;
    gpsEnabled?: boolean;
    gpsDeviceId?: string;
    notes?: string;
}

/** Body of POST /logistics/drivers (backend CreateDriverDto). */
export interface CreateDriverDto {
    driverCode: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    fullName: string;
    dateOfBirth: string;
    gender: string;
    email: string;
    mobileNumber: string;
    alternateNumber?: string;
    currentAddress: string;
    city?: string;
    state?: string;
    postalCode?: string;
    licenseNumber: string;
    licenseType: Driver['licenseType'];
    licenseIssueDate: string;
    licenseExpiryDate: string;
    joiningDate: string;
    transportCompanyId?: string;
    employmentType?: string;
    experienceYears: number;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    notes?: string;
}

export type UpdateDriverDto = Partial<CreateDriverDto> & { status?: Driver['status'] };

// ============================================================================
// Service Class
// ============================================================================

class FleetService {

    // ========================================================================
    // Vehicle Methods
    // ========================================================================

    /**
     * Get all vehicles
     */
    async getAllVehicles(): Promise<Vehicle[]> {
        const response = await apiClient.get<Vehicle[]>('/logistics/vehicles');
        return response.data;
    }

    /**
     * Get vehicle by ID
     */
    async getVehicleById(id: string): Promise<Vehicle> {
        const response = await apiClient.get<Vehicle>(`/logistics/vehicles/${id}`);
        return response.data;
    }

    /**
     * Create a new vehicle
     */
    async createVehicle(data: CreateVehicleDto): Promise<Vehicle> {
        const response = await apiClient.post<Vehicle>('/logistics/vehicles', data);
        return response.data;
    }

    /**
     * Update a vehicle
     */
    async updateVehicle(id: string, data: Partial<CreateVehicleDto>): Promise<Vehicle> {
        const response = await apiClient.put<Vehicle>(`/logistics/vehicles/${id}`, data);
        return response.data;
    }

    /**
     * Get available vehicles
     */
    async getAvailableVehicles(): Promise<Vehicle[]> {
        const response = await apiClient.get<Vehicle[]>('/logistics/vehicles?status=Available');
        return response.data;
    }

    // ========================================================================
    // Driver Methods
    // ========================================================================

    /**
     * Get all drivers
     */
    async getAllDrivers(): Promise<Driver[]> {
        const response = await apiClient.get<Driver[]>('/logistics/drivers');
            return response.data;
    }

    /**
     * Get driver by ID
     */
    async getDriverById(id: string): Promise<Driver> {
        const response = await apiClient.get<Driver>(`/logistics/drivers/${id}`);
        return response.data;
    }

    /**
     * Create a new driver
     */
    async createDriver(data: CreateDriverDto): Promise<Driver> {
        const response = await apiClient.post<Driver>('/logistics/drivers', data);
        return response.data;
    }

    /**
     * Update a driver
     */
    async updateDriver(id: string, data: UpdateDriverDto): Promise<Driver> {
        const response = await apiClient.put<Driver>(`/logistics/drivers/${id}`, data);
        return response.data;
    }

    /**
     * Delete a driver
     */
    async deleteDriver(id: string): Promise<void> {
        await apiClient.delete(`/logistics/drivers/${id}`);
    }

    /**
     * Get available drivers
     */
    async getAvailableDrivers(): Promise<Driver[]> {
        const response = await apiClient.get<Driver[]>('/logistics/drivers?status=Active');
        return response.data;
    }

}

export const fleetService = new FleetService();
