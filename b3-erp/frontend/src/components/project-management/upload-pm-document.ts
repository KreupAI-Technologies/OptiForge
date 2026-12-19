import { projectManagementService } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';

/**
 * A project document with its file: the document record, the file stored
 * against it (type pm-document), and the record pointing at the stored file.
 * A record whose file fails to upload is removed again, so the register never
 * lists a document with nothing behind it.
 */
export async function uploadPmDocument(
  file: File,
  meta: { projectId: string; projectName: string; documentType: string; category: string; version?: string; description?: string },
): Promise<void> {
  const doc: any = await projectManagementService.createPmDocument({
    projectId: meta.projectId,
    projectName: meta.projectName,
    documentName: file.name,
    documentType: meta.documentType,
    category: meta.category,
    version: meta.version || '1.0',
    fileFormat: (file.name.split('.').pop() || '').toUpperCase(),
    fileSize: `${(file.size / 1024 / 1024).toFixed(2)} MB`,
    status: 'Pending Approval',
    uploadDate: new Date().toISOString().slice(0, 10),
    ...(meta.description ? { description: meta.description } : {}),
  } as any);
  if (!doc?.id) throw new Error(`Could not create the document record for ${file.name}`);
  try {
    const stored = await AttachmentsService.upload(file, 'pm-document', String(doc.id));
    await projectManagementService.updatePmDocument(String(doc.id), { attachmentId: stored.id } as any);
  } catch (e) {
    await projectManagementService.deletePmDocument(String(doc.id)).catch(() => undefined);
    throw e;
  }
}
