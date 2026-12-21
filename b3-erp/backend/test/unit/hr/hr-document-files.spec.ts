import {
  HrDocumentService,
  HR_DOCUMENT_ATTACHMENT_TYPE,
  withoutFileFields,
} from '../../../src/modules/hr/services/hr-document.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

function fakeRepo() {
  const rows = new Map<string, any>();
  let n = 0;
  return {
    rows,
    create: (d: any) => ({ ...d }),
    save: async (d: any) => {
      if (!d.id) d.id = `doc-${++n}`;
      rows.set(d.id, { ...d });
      return d;
    },
    findOne: async ({ where: { id } }: any) => (rows.has(id) ? { ...rows.get(id) } : null),
    delete: async (id: string) => rows.delete(id),
    remove: async (d: any) => rows.delete(d.id),
  };
}

function fakeAttachments(fail = false) {
  const stored: any[] = [];
  return {
    stored,
    storeForRecord: jest.fn(async (file: any, entityType: string, entityId: string, by: string) => {
      if (fail || !file) throw new Error('File is required');
      const a = { id: `att-${stored.length + 1}`, entityType, entityId, by };
      stored.push(a);
      return { attachment: a, fileUrl: `/api/v1/attachments/${a.id}/download` };
    }),
    list: jest.fn(async (t: string, id: string) =>
      stored.filter((a) => a.entityType === t && a.entityId === id),
    ),
    remove: jest.fn(async (id: string) => {
      const i = stored.findIndex((a) => a.id === id);
      if (i >= 0) stored.splice(i, 1);
    }),
  };
}

const file = {
  originalname: 'passport.pdf',
  size: 2048,
  buffer: Buffer.from('x'),
  mimetype: 'application/pdf',
};
const asUser = <T>(fn: () => Promise<T>) =>
  TenantContext.run(
    { companyId: 'c1', userId: 'u1', username: 'hr.clerk', isSystemAdmin: false },
    fn,
  );

describe('HR document files', () => {
  it('drops client-supplied file fields from JSON bodies', () => {
    expect(
      withoutFileFields({
        title: 'A',
        fileUrl: 'https://evil.example',
        fileName: 'x',
        fileSize: '1',
      } as any),
    ).toEqual({ title: 'A' });
  });

  it('create and update ignore a client fileUrl', async () => {
    const repo = fakeRepo();
    const svc = new HrDocumentService(repo as any, fakeAttachments() as any);
    const doc = await svc.create({
      companyId: 'c1',
      title: 'A',
      fileUrl: 'https://evil.example',
    } as any);
    expect(doc.fileUrl).toBeUndefined();
    const updated = await svc.update(doc.id, {
      fileUrl: 'https://evil.example',
      title: 'B',
    } as any);
    expect(updated.fileUrl).toBeUndefined();
    expect(updated.title).toBe('B');
  });

  it('stores the file against the new row and records the signed-in uploader', async () => {
    const repo = fakeRepo();
    const att = fakeAttachments();
    const svc = new HrDocumentService(repo as any, att as any);
    const doc = await asUser(() =>
      svc.createWithFile(
        file as any,
        { companyId: 'c1', title: 'Passport', uploadedBy: 'someone-else', fileUrl: 'x' } as any,
      ),
    );
    expect(att.storeForRecord).toHaveBeenCalledWith(
      file,
      HR_DOCUMENT_ATTACHMENT_TYPE,
      doc.id,
      'hr.clerk',
    );
    expect(doc.fileUrl).toBe('/api/v1/attachments/att-1/download');
    expect(doc.fileName).toBe('passport.pdf');
    expect(doc.fileSize).toBe('2.0 KB');
    expect(doc.uploadedBy).toBe('hr.clerk');
  });

  it('removes the row again when the file cannot be stored', async () => {
    const repo = fakeRepo();
    const svc = new HrDocumentService(repo as any, fakeAttachments(true) as any);
    await expect(
      asUser(() => svc.createWithFile(undefined, { companyId: 'c1' } as any)),
    ).rejects.toThrow('File is required');
    expect(repo.rows.size).toBe(0);
  });

  it('replacing a file deletes the old one; deleting the document deletes its file', async () => {
    const repo = fakeRepo();
    const att = fakeAttachments();
    const svc = new HrDocumentService(repo as any, att as any);
    const doc = await asUser(() => svc.createWithFile(file as any, { companyId: 'c1' } as any));
    const replaced = await asUser(() =>
      svc.replaceFile(doc.id, { ...file, originalname: 'new.pdf' } as any),
    );
    expect(replaced.fileUrl).toBe('/api/v1/attachments/att-2/download');
    expect(att.stored.map((a) => a.id)).toEqual(['att-2']);
    await svc.remove(doc.id);
    expect(att.stored).toEqual([]);
    expect(repo.rows.size).toBe(0);
  });
});
