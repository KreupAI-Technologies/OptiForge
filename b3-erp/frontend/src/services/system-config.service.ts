/**
 * System Configuration Service
 * Handles all system configuration-related API operations for the IT Admin module
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export type ConfigCategory =
  | 'general'
  | 'security'
  | 'email'
  | 'notifications'
  | 'integrations'
  | 'workflow'
  | 'localization'
  | 'backup'
  | 'performance';

export type ConfigValueType = 'string' | 'number' | 'boolean' | 'json' | 'encrypted';

export interface SystemConfig {
  id: string;
  key: string;
  name: string;
  description: string;
  value: string;
  valueType: ConfigValueType;
  category: ConfigCategory;
  isEncrypted: boolean;
  isRequired: boolean;
  isEditable: boolean;
  defaultValue: string;
  validationPattern?: string;
  options?: string[];
  lastModifiedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSystemConfigDto {
  key: string;
  name: string;
  description: string;
  value: string;
  valueType: ConfigValueType;
  category: ConfigCategory;
  isEncrypted?: boolean;
  isRequired?: boolean;
  defaultValue: string;
  validationPattern?: string;
  options?: string[];
}

export interface UpdateSystemConfigDto {
  name?: string;
  description?: string;
  value?: string;
  validationPattern?: string;
  options?: string[];
}

export interface SystemConfigFilters {
  category?: ConfigCategory;
  valueType?: ConfigValueType;
  search?: string;
  page?: number;
  limit?: number;
}

// ============================================================================
// System Config Service Class
// ============================================================================

export class SystemConfigService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      // Auth is carried by the HttpOnly `access_token` cookie set on login.
      // `credentials: 'include'` attaches it so JwtAuthGuard-protected
      // it-admin endpoints receive the token.
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get all system configurations with optional filters
   */
  static async getAllConfigs(filters?: SystemConfigFilters): Promise<SystemConfig[]> {

    const queryParams = new URLSearchParams();
    if (filters?.category) queryParams.set('category', filters.category);
    if (filters?.valueType) queryParams.set('valueType', filters.valueType);
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request<SystemConfig[]>(`/it-admin/system-config?${queryParams.toString()}`);
  }

  /**
   * Get configuration by ID
   */
  static async getConfigById(id: string): Promise<SystemConfig> {
    return this.request<SystemConfig>(`/it-admin/system-config/${id}`);
  }

  /**
   * Get configuration by key
   */
  static async getConfigByKey(key: string): Promise<SystemConfig> {
    return this.request<SystemConfig>(`/it-admin/system-config/key/${key}`);
  }

  /**
   * Get configurations by category
   */
  static async getConfigsByCategory(): Promise<Record<ConfigCategory, SystemConfig[]>> {

    return this.request<Record<ConfigCategory, SystemConfig[]>>('/it-admin/system-config/by-category');
  }

  /**
   * Create a new system configuration
   */
  static async createConfig(data: CreateSystemConfigDto): Promise<SystemConfig> {
    return this.request<SystemConfig>('/it-admin/system-config', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing system configuration
   */
  static async updateConfig(id: string, data: UpdateSystemConfigDto): Promise<SystemConfig> {
    return this.request<SystemConfig>(`/it-admin/system-config/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete a system configuration
   */
  static async deleteConfig(id: string): Promise<void> {
    await this.request<void>(`/it-admin/system-config/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Reset configuration to default value
   */
  static async resetToDefault(id: string): Promise<SystemConfig> {
    return this.request<SystemConfig>(`/it-admin/system-config/${id}/reset`, {
      method: 'POST',
    });
  }

  /**
   * Get configuration statistics
   */
  static async getStatistics(): Promise<{
    totalConfigs: number;
    configsByCategory: Record<string, number>;
    editableConfigs: number;
    encryptedConfigs: number;
    recentlyModified: number;
  }> {

    return this.request<{
      totalConfigs: number;
      configsByCategory: Record<string, number>;
      editableConfigs: number;
      encryptedConfigs: number;
      recentlyModified: number;
    }>('/it-admin/system-config/statistics');
  }
}

// Export singleton instance
export const systemConfigService = SystemConfigService;
