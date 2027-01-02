
import axiosInstance from '@/lib/api-client';

export interface Discrepancy {
    id: string;
    projectId: string;
    type: string;
    description: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    status: 'OPEN' | 'RESOLVED';
    resolvedBy?: string;
    resolutionNotes?: string;
    createdAt: string;
}

export interface ClientApproval {
    id: string;
    projectId: string;
    attachmentId: string;
    clientEmail: string;
    status: 'SENT' | 'VIEWED' | 'APPROVED' | 'REJECTED';
    comments: string | null;
    answeredBy: string | null;
    answeredAt: string | null;
    expiresAt: string | null;
    createdAt: string;
}

export interface ClientApprovalRequest extends ClientApproval {
    link: string;
    emailSent: boolean;
}

class DesignVerificationService {
    async getDiscrepancies(projectId: string): Promise<Discrepancy[]> {
        const response = await axiosInstance.get(`/api/design-verification/discrepancies/${projectId}`);
        return response.data;
    }

    async detect(projectId: string): Promise<number> {
        const response = await axiosInstance.post(`/api/design-verification/detect/${projectId}`);
        return response.data;
    }

    async resolveDiscrepancy(id: string, data: { resolvedBy: string; notes: string }): Promise<Discrepancy> {
        const response = await axiosInstance.patch(`/api/design-verification/discrepancies/${id}/resolve`, data);
        return response.data;
    }

    async getSurveys(projectId: string): Promise<any[]> {
        const response = await axiosInstance.get(`/api/design-verification/surveys/${projectId}`);
        return response.data;
    }

    /** Mails the client a link to the drawing; the link comes back too, to pass on by hand. */
    async requestClientApproval(projectId: string, attachmentId: string, clientEmail: string): Promise<ClientApprovalRequest> {
        const response = await axiosInstance.post('/api/design-verification/approvals/request', {
            projectId,
            attachmentId,
            clientEmail
        });
        return response.data;
    }

    /** What was sent to the client of a project, newest first. */
    async getClientApprovals(projectId: string): Promise<ClientApproval[]> {
        const response = await axiosInstance.get(`/api/design-verification/approvals/project/${projectId}`);
        return response.data;
    }
}

export const designVerificationService = new DesignVerificationService();
