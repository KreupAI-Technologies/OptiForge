import { apiClient } from './api/client';

/**
 * The backend returns bare JSON (arrays / entities); older callers expected an
 * `{ data }` envelope. Accept both.
 */
const unwrap = (r: unknown): any => {
    if (r && typeof r === 'object' && !Array.isArray(r) && 'data' in r) {
        const keys = Object.keys(r);
        if (keys.length === 1 || 'success' in r || 'total' in r || 'meta' in r) return (r as { data: unknown }).data;
    }
    return r;
};


export interface Permission {
    id: string;
    module: string;
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canApprove: boolean;
    roleId: string;
}

export interface Role {
    id: string;
    roleCode: string;
    roleName: string;
    category: string;
    description?: string;
    isActive: boolean;
    permissions?: Permission[];
    users?: User[];
    companyId: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface User {
    id: string;
    username: string;
    email?: string;
    fullName?: string;
    employeeCode?: string;
    employeeId?: string;
    employee?: {
        id: string;
        firstName: string;
        lastName: string;
        designation?: { name: string };
        department?: { name: string };
        branchId?: string;
        grade?: string;
        phone?: string;
        employmentStatus?: string;
        employmentType?: string;
    };
    roleId?: string;
    role?: Role;
    accessLevel: string;
    isActive: boolean;
    mfaEnabled: boolean;
    accountLocked: boolean;
    companyId: string;
    lastLogin?: string;
    createdAt?: string;
}

export interface DocumentType {
    id: string;
    typeCode: string;
    typeName: string;
    category: string;
    description?: string;
    isMandatory: boolean;
    isVerificationRequired: boolean;
    validityPeriod?: number;
    renewalRequired: boolean;
    allowedFormats: string[];
    maxFileSizeMB: number;
    multipleFilesAllowed: boolean;
    encryptionRequired: boolean;
    applicableFor: string;
    requiredForJoining: boolean;
    requiredForPayroll: boolean;
    isActive: boolean;
    companyId: string;
}

export interface NumberSeries {
    id: string;
    seriesCode: string;
    seriesName: string;
    documentType: string;
    module: string;
    prefix?: string;
    suffix?: string;
    separator: string;
    paddingLength: number;
    includeYear: boolean;
    includeMonth: boolean;
    yearFormat: string;
    monthFormat: string;
    currentNumber: number;
    startingNumber: number;
    endingNumber: number;
    incrementBy: number;
    resetFrequency: string;
    lastResetDate: string;
    nextResetDate?: string;
    allowDuplicates: boolean;
    allowManualEntry: boolean;
    validateSequence: boolean;
    defaultSeries: boolean;
    applicableLocations: string[];
    applicableDepartments: string[];
    isActive: boolean;
    companyId: string;
}

class SystemMastersService {
    async getAllUsers(companyId: string): Promise<User[]> {
        const response = await apiClient.get<User[]>(`/common-masters/users?companyId=${companyId}`);
        return unwrap(response) || [];
    }

    async getAllRoles(companyId: string): Promise<Role[]> {
        const response = await apiClient.get<Role[]>(`/common-masters/roles?companyId=${companyId}`);
        return unwrap(response) || [];
    }

    async getAllDocumentTypes(companyId: string): Promise<DocumentType[]> {
        const response = await apiClient.get<DocumentType[]>(`/common-masters/document-types?companyId=${companyId}`);
        return unwrap(response) || [];
    }

    async getAllNumberSeries(companyId: string): Promise<NumberSeries[]> {
        const response = await apiClient.get<NumberSeries[]>(`/common-masters/number-series?companyId=${companyId}`);
        return unwrap(response) || [];
    }

    // --- Document Type CRUD ---
    async createDocumentType(data: Partial<DocumentType> & { companyId: string }): Promise<DocumentType> {
        const response = await apiClient.post<DocumentType>('/common-masters/document-types', data);
        return unwrap(response);
    }

    async updateDocumentType(id: string, data: Partial<DocumentType>): Promise<DocumentType> {
        const response = await apiClient.put<DocumentType>(`/common-masters/document-types/${id}`, data);
        return unwrap(response);
    }

    async deleteDocumentType(id: string): Promise<void> {
        await apiClient.delete(`/common-masters/document-types/${id}`);
    }

    // --- Number Series CRUD ---
    async createNumberSeries(data: Partial<NumberSeries> & { companyId: string }): Promise<NumberSeries> {
        const response = await apiClient.post<NumberSeries>('/common-masters/number-series', data);
        return unwrap(response);
    }

    async updateNumberSeries(id: string, data: Partial<NumberSeries>): Promise<NumberSeries> {
        const response = await apiClient.put<NumberSeries>(`/common-masters/number-series/${id}`, data);
        return unwrap(response);
    }

    async deleteNumberSeries(id: string): Promise<void> {
        await apiClient.delete(`/common-masters/number-series/${id}`);
    }
}

export const systemMastersService = new SystemMastersService();
