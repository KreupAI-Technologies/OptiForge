import axiosInstance from '@/lib/api-client';

export type ToolDeploymentStatus = 'ISSUED' | 'RETURNED' | 'LOST' | 'DAMAGED';

export interface ToolDeployment {
    id: string;
    /** Code of the tool in the installation tool register. */
    toolId: string;
    toolName?: string | null;
    category?: string | null;
    projectId: string;
    status: ToolDeploymentStatus;
    issuedAt: string;
    returnedAt?: string;
    conditionAtIssue?: string;
    conditionAtReturn?: string;
    depreciationValue: number;
    issuedBy?: string;
    returnedBy?: string;
}

export type InstallationToolStatus = 'available' | 'issued' | 'maintenance' | 'missing';

export interface InstallationTool {
    id: string;
    code: string;
    name: string;
    category: string;
    condition: string;
    status: InstallationToolStatus;
    currentProjectId: string | null;
    lastCheckedAt: string | null;
    notes: string | null;
}

export const TOOL_CATEGORIES = ['Power Tool', 'Hand Tool', 'Safety Gear', 'Measuring'] as const;
export const TOOL_CONDITIONS = ['Good', 'Fair', 'Poor'] as const;

/** The server's message for a failed request (validation, not available, ...). */
export function toolErrorMessage(error: unknown, fallback: string): string {
    const msg = (error as any)?.response?.data?.message;
    if (Array.isArray(msg)) return msg.join('; ');
    if (typeof msg === 'string' && msg) return msg;
    return fallback;
}

export const toolDeploymentService = {
    // --- Tool register ---
    async listTools(filter: { status?: InstallationToolStatus; search?: string } = {}): Promise<InstallationTool[]> {
        const response = await axiosInstance.get('/project-management/tools/register', { params: filter });
        return response.data;
    },

    async createTool(data: { code: string; name: string; category?: string; condition?: string; notes?: string }): Promise<InstallationTool> {
        const response = await axiosInstance.post('/project-management/tools/register', data);
        return response.data;
    },

    async updateTool(
        id: string,
        data: { name?: string; category?: string; condition?: string; status?: InstallationToolStatus; notes?: string },
    ): Promise<InstallationTool> {
        const response = await axiosInstance.patch(`/project-management/tools/register/${id}`, data);
        return response.data;
    },

    // --- Site deployments ---
    async issueTool(data: { toolId: string; projectId: string; condition?: string; issuedBy?: string }): Promise<ToolDeployment> {
        const response = await axiosInstance.post('/project-management/tools/issue', data);
        return response.data;
    },

    /** Issue several register tools to a site at once (refused as a whole if any is unavailable). */
    async issueTools(projectId: string, toolIds: string[]): Promise<ToolDeployment[]> {
        const response = await axiosInstance.post('/project-management/tools/issue-batch', { projectId, toolIds });
        return response.data;
    },

    async returnTool(data: {
        deploymentId: string;
        condition?: string;
        depreciation?: number;
        outcome?: 'RETURNED' | 'DAMAGED' | 'LOST';
        returnedBy?: string;
    }): Promise<ToolDeployment> {
        const response = await axiosInstance.post('/project-management/tools/return', data);
        return response.data;
    },

    async getToolHistory(toolId: string): Promise<ToolDeployment[]> {
        const response = await axiosInstance.get(`/project-management/tools/history/${encodeURIComponent(toolId)}`);
        return response.data;
    },

    async getDeployedTools(projectId: string): Promise<ToolDeployment[]> {
        const response = await axiosInstance.get(`/project-management/tools/project/${projectId}`);
        return response.data;
    },

    async getAllDeployments(): Promise<ToolDeployment[]> {
        const response = await axiosInstance.get('/project-management/tools/all');
        return response.data;
    }
};
