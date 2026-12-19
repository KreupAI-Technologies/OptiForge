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

export interface Driver {
    id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
    fullName: string;
    email: string;
    phone: string;
    alternatePhone?: string;
    address: string;
    city: string;
    state: string;
    licenseNumber: string;
    licenseType: 'LMV' | 'HMV' | 'Transport';
    licenseExpiry: string;
    dateOfBirth: string;
    dateOfJoining: string;
    experience: number;
    status: 'Active' | 'On Leave' | 'Inactive' | 'Suspended';
    assignedVehicleId?: string;
    assignedVehicleNumber?: string;
    currentTripId?: string;
    rating: number;
    totalTrips: number;
    totalDistance: number;
    emergencyContactName: string;
    emergencyContactPhone: string;
    bloodGroup?: string;
    medicalCertificateExpiry?: string;
    profileImageUrl?: string;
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

export interface CreateDriverDto {
    employeeId: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    alternatePhone?: string;
    address: string;
    city: string;
    state: string;
    licenseNumber: string;
    licenseType: Driver['licenseType'];
    licenseExpiry: string;
    dateOfBirth: string;
    dateOfJoining: string;
    experience: number;
    emergencyContactName: string;
    emergencyContactPhone: string;
    bloodGroup?: string;
    medicalCertificateExpiry?: string;
}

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
    async updateDriver(id: string, data: Partial<CreateDriverDto>): Promise<Driver> {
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
