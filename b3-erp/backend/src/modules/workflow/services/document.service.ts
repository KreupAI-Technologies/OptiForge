
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { hasPermission } from '../../../common/access';
import { User } from '../../it-admin/entities/user.entity';
import { ApprovalStep } from '../entities/approval-step.entity';
import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { WorkflowDocument } from '../entities/workflow-document.entity';
import { ApprovalService } from './approval.service';
import { AttachmentsService } from '../../attachments/services/attachments.service';

@Injectable()
export class DocumentService {
    private readonly logger = new Logger(DocumentService.name);

    constructor(
        @InjectRepository(WorkflowDocument)
        private documentRepository: Repository<WorkflowDocument>,
        private readonly approvalService: ApprovalService,
        private readonly attachments: AttachmentsService,
    ) { }

    /**
     * Upload a new document
     */
    async uploadDocument(
        file: any, // Express.Multer.File
        projectId: string,
        documentType: string,
        userId: string,
        metadata: any = {},
    ): Promise<WorkflowDocument> {
        const { fileUrl } = await this.attachments.storeForRecord(
            file,
            'workflow-document',
            projectId,
            userId,
        );

        const document = this.documentRepository.create({
            projectId,
            documentType,
            fileName: file.originalname,
            fileUrl,
            fileSize: file.size,
            mimeType: file.mimetype,
            version: '1.0',
            status: 'draft',
            uploadedBy: userId,
            metadata,
        });

        return this.documentRepository.save(document);
    }

    /**
     * Create a new version of an existing document
     */
    async createVersion(
        documentId: string,
        file: any,
        userId: string,
        changeDescription: string,
    ): Promise<WorkflowDocument> {
        const existingDoc = await this.documentRepository.findOne({ where: { id: documentId } });
        if (!existingDoc) {
            throw new NotFoundException(`Document ${documentId} not found`);
        }

        const { fileUrl } = await this.attachments.storeForRecord(
            file,
            'workflow-document',
            existingDoc.projectId,
            userId,
        );

        // Increment version
        const newVersion = this.incrementVersion(existingDoc.version);

        // Create new document record (or update existing if we want to keep history separately)
        // Here we create a new record for the new version to keep full history
        const newDoc = this.documentRepository.create({
            ...existingDoc,
            id: undefined, // Generate new ID
            fileName: file.originalname,
            fileUrl,
            fileSize: file.size,
            mimeType: file.mimetype,
            version: newVersion,
            status: 'draft',
            uploadedBy: userId,
            uploadedAt: new Date(),
            metadata: {
                ...existingDoc.metadata,
                previousVersionId: existingDoc.id,
                changeDescription,
            },
        });

        return this.documentRepository.save(newDoc);
    }

    /**
     * Get document by ID
     */
    async getDocument(id: string): Promise<WorkflowDocument> {
        const doc = await this.documentRepository.findOne({ where: { id } });
        if (!doc) {
            throw new NotFoundException(`Document ${id} not found`);
        }
        return doc;
    }

    /**
     * A document as the caller may see it: project viewers, the uploader and
     * anyone named as an approver on it. Others get "not found" so ids can't
     * be probed.
     */
    async getDocumentFor(
        id: string,
        caller: { id?: string; username?: string; isSystemAdmin?: boolean; permissions?: string[] } | undefined,
    ): Promise<WorkflowDocument> {
        const doc = await this.getDocument(id);
        if (!caller?.id) throw new NotFoundException(`Document ${id} not found`);
        if (caller.isSystemAdmin || hasPermission(caller.permissions ?? [], 'PROJECT_VIEW')) return doc;
        if (doc.uploadedBy && doc.uploadedBy === caller.id) return doc;
        const who = [caller.id, caller.username].filter((v): v is string => !!v);
        // Under review (referenceId) or attached to an approval (metadata.approvalId).
        const attachedTo = (doc.metadata as any)?.approvalId;
        const approvals = await this.documentRepository.manager.getRepository(WorkflowApproval).find({
            where: [
                { referenceId: doc.id },
                ...(typeof attachedTo === 'string' && USER_ID.test(attachedTo) ? [{ id: attachedTo }] : []),
            ],
            select: ['id', 'createdBy'],
        });
        if (approvals.some((a) => a.createdBy && who.includes(a.createdBy))) return doc;
        if (approvals.length) {
            const assigned = await this.documentRepository.manager.getRepository(ApprovalStep).count({
                where: { approvalId: In(approvals.map((a) => a.id)), approverId: In(who) },
            });
            if (assigned > 0) return doc;
        }
        throw new NotFoundException(`Document ${id} not found`);
    }

    /**
     * Get all versions of a document
     * This assumes we can link them via metadata or some other ID.
     * For simplicity, let's assume we filter by projectId and documentType + fileName
     */
    async getDocumentVersions(projectId: string, documentType: string, fileName: string): Promise<WorkflowDocument[]> {
        return this.documentRepository.find({
            where: { projectId, documentType, fileName },
            order: { version: 'DESC' },
        });
    }

    /**
     * Check if a document of a specific type exists for a project
     */
    async checkDocumentExists(projectId: string, documentType: string): Promise<boolean> {
        const count = await this.documentRepository.count({
            where: { projectId, documentType },
        });
        return count > 0;
    }


    private incrementVersion(version: string): string {
        const parts = version.split('.');
        if (parts.length === 2) {
            const major = parseInt(parts[0], 10);
            const minor = parseInt(parts[1], 10);
            return `${major}.${minor + 1}`;
        }
        return version + '.1';
    }

    /**
     * Compare two versions of a document: file details and metadata. File
     * contents are not diffed (most uploads are binary: PDF, CAD, images).
     */
    async compareVersions(docId1: string, docId2: string): Promise<any> {
        const doc1 = await this.getDocument(docId1);
        const doc2 = await this.getDocument(docId2);

        return {
            doc1: { version: doc1.version, fileName: doc1.fileName, size: doc1.fileSize },
            doc2: { version: doc2.version, fileName: doc2.fileName, size: doc2.fileSize },
            metadataDiff: this.getMetadataDiff(doc1.metadata, doc2.metadata),
        };
    }

    private getMetadataDiff(meta1: any, meta2: any): any {
        // Simple key-value diff
        const diff: Record<string, any> = {};
        const keys = new Set([...Object.keys(meta1 || {}), ...Object.keys(meta2 || {})]);

        keys.forEach(key => {
            if (meta1?.[key] !== meta2?.[key]) {
                diff[key] = { from: meta1?.[key], to: meta2?.[key] };
            }
        });
        return diff;
    }

    /**
     * Submit a document for parallel approval
     */
    async submitForApproval(documentId: string, approverIds: string[], submittedBy: string): Promise<any> {
        const document = await this.getDocument(documentId);
        if (!document) {
            throw new NotFoundException(`Document with ID ${documentId} not found.`);
        }
        approverIds = await this.checkApprovers(approverIds, submittedBy);

        // Update document status
        document.status = 'pending_review';
        await this.documentRepository.save(document);

        // Initiate parallel approval process
        const steps = approverIds.map(id => ({
            approverId: id,
            stepNumber: 1
        }));

        const approvalProcess = await this.approvalService.createApproval(
            document.projectId,
            'document_approval',
            documentId,
            'parallel',
            steps,
            submittedBy,
            'Document submitted for approval'
        );

        return {
            message: `Document ${documentId} submitted for approval.`,
            approvalProcessId: approvalProcess.id,
            documentStatus: document.status,
        };
    }

    /** Approvers are distinct users of this company, other than the submitter. */
    private async checkApprovers(approverIds: unknown, submittedBy: string): Promise<string[]> {
        if (!Array.isArray(approverIds) || approverIds.length === 0) {
            throw new BadRequestException('approverIds must list at least one user');
        }
        const ids = [...new Set(approverIds.map((v) => String(v)))];
        if (ids.length > 20) throw new BadRequestException('At most 20 approvers');
        if (ids.some((v) => !UUID.test(v))) throw new BadRequestException('approverIds must be user ids');
        if (submittedBy && ids.includes(submittedBy)) {
            throw new BadRequestException('You cannot approve your own document');
        }
        const found = await this.documentRepository.manager.getRepository(User).count({ where: { id: In(ids) } });
        if (found !== ids.length) throw new NotFoundException('One or more approvers were not found');
        return ids;
    }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USER_ID = UUID;
