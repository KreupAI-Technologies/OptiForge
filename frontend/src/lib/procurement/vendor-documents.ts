import { AttachmentsService } from '@/services/attachments.service';

interface VendorDocument {
  url: string;
  file?: File;
}

/** Stores the files that were just chosen and returns the documents with links that last. */
export async function storeDocuments<T extends VendorDocument>(vendorId: string, documents: T[]): Promise<Omit<T, 'file'>[]> {
  return Promise.all(
    documents.map(async ({ file, ...doc }) => {
      if (!file) return doc;
      const stored = await AttachmentsService.upload(file, 'vendor', vendorId);
      return { ...doc, url: `/api/v1/attachments/${stored.id}/download` };
    }),
  );
}
