import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DocumentService } from '../../../src/modules/workflow/services/document.service';
import { ApprovalStep } from '../../../src/modules/workflow/entities/approval-step.entity';
import { WorkflowApproval } from '../../../src/modules/workflow/entities/workflow-approval.entity';
import { User } from '../../../src/modules/it-admin/entities/user.entity';
import { requiredPermission } from '../../../src/common/access';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const doc = { id: 'd1', projectId: 'p1', uploadedBy: 'uploader', status: 'draft', metadata: {} };

function build(opts: { approvals?: any[]; assigned?: number; users?: number } = {}) {
  const repos = new Map<any, any>([
    [WorkflowApproval, { find: jest.fn(async () => opts.approvals ?? []) }],
    [ApprovalStep, { count: jest.fn(async () => opts.assigned ?? 0) }],
    [User, { count: jest.fn(async () => opts.users ?? 0) }],
  ]);
  const documentRepository = {
    findOne: jest.fn(async () => ({ ...doc })),
    save: jest.fn(async (d: any) => d),
    manager: { getRepository: (e: any) => repos.get(e) },
  };
  const approvalService = { createApproval: jest.fn(async () => ({ id: 'a1' })) };
  const svc = new DocumentService(documentRepository as any, approvalService as any, {} as any);
  return { svc, approvalService };
}

describe('workflow documents access', () => {
  it('lets project viewers and the uploader open a document', async () => {
    const { svc } = build();
    await expect(
      svc.getDocumentFor('d1', { id: 'x', permissions: ['PROJECT_VIEW'] }),
    ).resolves.toBeTruthy();
    await expect(
      svc.getDocumentFor('d1', { id: 'uploader', permissions: [] }),
    ).resolves.toBeTruthy();
  });

  it('lets an assigned approver open it and hides it from everyone else', async () => {
    await expect(
      build({ approvals: [{ id: 'a1' }], assigned: 1 }).svc.getDocumentFor('d1', {
        id: 'appr',
        permissions: [],
      }),
    ).resolves.toBeTruthy();
    await expect(
      build({ approvals: [{ id: 'a1' }], assigned: 0 }).svc.getDocumentFor('d1', {
        id: 'other',
        permissions: [],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('submits with company approvers only, never the submitter', async () => {
    const ok = build({ users: 2 });
    await ok.svc.submitForApproval('d1', [U1, U2, U1], 'me');
    expect(ok.approvalService.createApproval).toHaveBeenCalledWith(
      'p1',
      'document_approval',
      'd1',
      'parallel',
      [
        { approverId: U1, stepNumber: 1 },
        { approverId: U2, stepNumber: 1 },
      ],
      'me',
      expect.any(String),
    );
    await expect(
      build({ users: 1 }).svc.submitForApproval('d1', [U1, U2], 'me'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(build({ users: 1 }).svc.submitForApproval('d1', [U1], U1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(build().svc.submitForApproval('d1', [], 'me')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('maps workflow documents to the project module', () => {
    expect(requiredPermission('POST', 'workflow/documents/upload')).toBe('PROJECT_CREATE');
    expect(requiredPermission('GET', 'workflow/documents/compare')).toBe('PROJECT_VIEW');
  });
});
