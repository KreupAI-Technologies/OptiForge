import { apiClient } from './api/client';

// ============================================================================
// Interfaces
// ============================================================================

export interface RouteStop {
    id: string;
    sequence: number;
    locationName: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    latitude?: number;
    longitude?: number;
    stopType: 'Pickup' | 'Delivery' | 'Waypoint';
    estimatedArrival?: string;
    estimatedDuration: number; // in minutes
    notes?: string;
}

export interface Route {
    id: string;
    routeCode: string;
    routeName: string;
    description?: string;
    origin: string;
    originCity: string;
    originState: string;
    destination: string;
    destinationCity: string;
    destinationState: string;
    totalDistance: number; // in km
    estimatedDuration: number; // in minutes
    stops: RouteStop[];
    status: 'Active' | 'Inactive' | 'Under Construction' | 'Blocked';
    routeType: 'Direct' | 'Multi-stop' | 'Circular' | 'Scheduled';
    tollCost?: number;
    fuelCostEstimate?: number;
    preferredVehicleType?: string;
    restrictions?: string[];
    createdAt: string;
    updatedAt: string;
}

export interface Trip {
    id: string;
    tripNumber: string;
    routeId: string;
    routeCode: string;
    routeName: string;
    vehicleId: string;
    vehicleNumber: string;
    driverId: string;
    driverName: string;
    shipmentIds: string[];
    plannedStartTime: string;
    plannedEndTime: string;
    actualStartTime?: string;
    actualEndTime?: string;
    status: 'Planned' | 'In Progress' | 'Completed' | 'Cancelled' | 'Delayed';
    currentLocation?: string;
    currentLatitude?: number;
    currentLongitude?: number;
    distanceCovered?: number;
    fuelConsumed?: number;
    delays?: {
        reason: string;
        duration: number;
        reportedAt: string;
    }[];
    notes?: string;
    createdAt: string;
    updatedAt: string;
}

export interface TripFilters {
    status?: string;
    driverId?: string;
    vehicleId?: string;
    routeId?: string;
    dateFrom?: string;
    dateTo?: string;
}

export interface CreateRouteDto {
    routeCode: string;
    routeName: string;
    description?: string;
    origin: string;
    originCity: string;
    originState: string;
    destination: string;
    destinationCity: string;
    destinationState: string;
    totalDistance: number;
    estimatedDuration: number;
    routeType?: Route['routeType'];
    tollCost?: number;
    fuelCostEstimate?: number;
}

export interface CreateTripDto {
    routeId: string;
    vehicleId: string;
    driverId: string;
    shipmentIds: string[];
    plannedStartTime: string;
    plannedEndTime: string;
    notes?: string;
}

// ============================================================================
// Service Class
// ============================================================================

/** The API's route as the screens read it. */
export function routeFromApi(r: any): Route {
    return {
        ...r,
        origin: r.originName ?? r.originCity ?? '',
        destination: r.destinationName ?? r.destinationCity ?? '',
        totalDistance: Number(r.totalDistance) || 0,
        estimatedDuration: Number(r.estimatedDurationMinutes) || 0,
        tollCost: Number(r.estimatedTollCharges) || 0,
        fuelCostEstimate: Number(r.estimatedFuelCost) || 0,
        stops: (r.stops ?? []).map((s: any) => ({ ...s, locationName: s.locationName ?? s.stopName ?? '' })),
    };
}

/** A route form as the API stores it. */
export function routeToApi(data: Partial<CreateRouteDto>): Record<string, unknown> {
    const { origin, destination, estimatedDuration, tollCost, fuelCostEstimate, ...rest } = data;
    return {
        ...rest,
        originName: origin,
        originAddress: origin,
        destinationName: destination,
        destinationAddress: destination,
        estimatedDurationMinutes: estimatedDuration,
        estimatedTollCharges: tollCost,
        estimatedFuelCost: fuelCostEstimate,
    };
}

class RouteService {

    // ========================================================================
    // Route Methods
    // ========================================================================

    /**
     * Get all routes
     */
    async getAllRoutes(): Promise<Route[]> {
        const response = await apiClient.get<Route[]>('/logistics/routes');
        return response.data.map(routeFromApi);
    }

    /**
     * Get route by ID
     */
    async getRouteById(id: string): Promise<Route> {
        const response = await apiClient.get<Route>(`/logistics/routes/${id}`);
        return routeFromApi(response.data);
    }

    /**
     * Create a new route
     */
    async createRoute(data: CreateRouteDto): Promise<Route> {
        const response = await apiClient.post<Route>('/logistics/routes', routeToApi(data));
        return routeFromApi(response.data);
    }

    /**
     * Update a route
     */
    async updateRoute(id: string, data: Partial<CreateRouteDto>): Promise<Route> {
        const response = await apiClient.put<Route>(`/logistics/routes/${id}`, routeToApi(data));
        return routeFromApi(response.data);
    }
    /**
     * Optimize a route
     */
    async optimizeRoute(id: string): Promise<Route> {
        const response = await apiClient.post<Route>(`/logistics/routes/${id}/optimize`, {});
        return response.data;
    }

    /**
     * Batch-optimize all active routes via the deterministic backend heuristic.
     * Returns an aggregate summary of what was re-sequenced.
     */
    async optimizeAllRoutes(): Promise<{
        routesConsidered: number;
        routesOptimized: number;
        stopsReordered: number;
        optimizedAt: string;
        routes: Array<{
            id: string;
            routeCode: string;
            routeName: string;
            numberOfStops: number;
            reordered: boolean;
        }>;
    }> {
        const response = await apiClient.post<{
            routesConsidered: number;
            routesOptimized: number;
            stopsReordered: number;
            optimizedAt: string;
            routes: Array<{
                id: string;
                routeCode: string;
                routeName: string;
                numberOfStops: number;
                reordered: boolean;
            }>;
        }>('/logistics/routes/optimize', {});
        return response.data;
    }

    /**
     * Get freight charges and variance analysis
     */
    async getFreightAnalysis(): Promise<any> {
        const response = await apiClient.get<any>('/logistics/freight-charges/analysis');
        return response.data;
    }

    /**
     * Get active routes
     */
    async getActiveRoutes(): Promise<Route[]> {
        const response = await apiClient.get<Route[]>('/logistics/routes?status=Active');
        return response.data.map(routeFromApi);
    }

    // ========================================================================
    // Trip Methods
    // ========================================================================

    /**
     * Get all trips with optional filters
     */
    async getAllTrips(filters?: TripFilters): Promise<{ data: Trip[]; total: number }> {
        const params = new URLSearchParams();
        if (filters?.status) params.append('status', filters.status);
        if (filters?.driverId) params.append('driverId', filters.driverId);
        if (filters?.vehicleId) params.append('vehicleId', filters.vehicleId);
        if (filters?.routeId) params.append('routeId', filters.routeId);
        if (filters?.dateFrom) params.append('dateFrom', filters.dateFrom);
        if (filters?.dateTo) params.append('dateTo', filters.dateTo);

        const response = await apiClient.get<any>(`/logistics/trips?${params.toString()}`);
        // The API answers with a plain list.
        const trips: Trip[] = Array.isArray(response.data) ? response.data : response.data?.data ?? [];
        return { data: trips, total: trips.length };
    }

    /**
     * Get trip by ID
     */
    async getTripById(id: string): Promise<Trip> {
        const response = await apiClient.get<Trip>(`/logistics/trips/${id}`);
        return response.data;
    }

    /**
     * Create a new trip
     */
    async createTrip(data: CreateTripDto): Promise<Trip> {
        const response = await apiClient.post<Trip>('/logistics/trips', data);
        return response.data;
    }

    /**
     * Update a trip
     */
    async updateTrip(id: string, data: Partial<Trip>): Promise<Trip> {
        const response = await apiClient.put<Trip>(`/logistics/trips/${id}`, data);
        return response.data;
    }

    /**
     * Start a trip
     */
    async startTrip(id: string): Promise<Trip> {
        const response = await apiClient.post<Trip>(`/logistics/trips/${id}/start`, {});
        return response.data;
    }

    /**
     * Complete a trip
     */
    async completeTrip(id: string, distanceCovered?: number, fuelConsumed?: number): Promise<Trip> {
        const response = await apiClient.post<Trip>(`/logistics/trips/${id}/complete`, {
            distanceCovered,
            fuelConsumed
        });
        return response.data;
    }

    /**
     * Cancel a trip
     */
    async cancelTrip(id: string, reason?: string): Promise<Trip> {
        const response = await apiClient.post<Trip>(`/logistics/trips/${id}/cancel`, { reason });
        return response.data;
    }

}

export const routeService = new RouteService();
