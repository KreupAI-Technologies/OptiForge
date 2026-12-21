import { BadRequestException } from '@nestjs/common';
import { AttachmentsService } from '../../../src/modules/attachments/services/attachments.service';

describe('AttachmentsService.storeForRecord', () => {
  const make = () => {
    const puts: Array<{ key: string; body: Buffer }> = [];
    const storage: any = {
      put: jest.fn(async (key: string, body: Buffer) => {
        puts.push({ key, body });
        return { storageKey: `local:${key}`, provider: 'local' };
      }),
    };
    const repo: any = {
      create: (row: any) => row,
      save: jest.fn(async (row: any) => ({ ...row, id: 'att-1' })),
    };
    return { service: new AttachmentsService(repo, storage), puts, repo };
  };

  it('keeps the bytes and returns the download path', async () => {
    const { service, puts, repo } = make();
    const out = await service.storeForRecord(
      {
        originalname: 'plan.pdf',
        mimetype: 'application/pdf',
        size: 3,
        buffer: Buffer.from('abc'),
      },
      'project',
      'p1',
      'u1',
    );
    expect(puts).toHaveLength(1);
    expect(puts[0].body.toString()).toBe('abc');
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'project',
        entityId: 'p1',
        uploadedBy: 'u1',
        fileName: 'plan.pdf',
      }),
    );
    expect(out.fileUrl).toBe('/api/v1/attachments/att-1/download');
  });

  it('refuses a missing or empty upload', async () => {
    const { service } = make();
    await expect(service.storeForRecord(undefined, 'project', 'p1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.storeForRecord({ originalname: 'x', mimetype: 'x', size: 0 } as any, 'project', 'p1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('no upload path invents a file URL', () => {
  it('nothing fabricates storage URLs any more', () => {
    const fs = require('fs');
    const path = require('path');
    const src = path.resolve(__dirname, '../../../src');
    const walk = (d: string): string[] =>
      fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap((e: any) =>
          e.isDirectory()
            ? walk(path.join(d, e.name))
            : e.name.endsWith('.ts')
              ? [path.join(d, e.name)]
              : [],
        );
    const offenders = walk(src).filter((f) =>
      /mockS3Upload|s3\.amazonaws\.com\/bucket|local:\/\/workflow-attachments|`\/uploads\/projects\//.test(
        fs.readFileSync(f, 'utf8'),
      ),
    );
    expect(offenders.map((f) => path.relative(src, f))).toEqual([]);
  });
});
