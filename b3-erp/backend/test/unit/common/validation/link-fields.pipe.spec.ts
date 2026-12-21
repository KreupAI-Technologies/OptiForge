import { BadRequestException } from '@nestjs/common';
import {
  LinkFieldsPipe,
  unsafeLinkReason,
} from '../../../../src/common/validation/link-fields.pipe';

const pipe = new LinkFieldsPipe();
const body = (value: unknown) => pipe.transform(value, { type: 'body' } as any);

describe('LinkFieldsPipe', () => {
  it('accepts app paths, web, mail, phone and raster data images', () => {
    for (const ok of [
      '/api/v1/attachments/1/download',
      'https://example.com/a.pdf',
      'http://example.com',
      'www.example.com',
      'mailto:a@b.c',
      'tel:+91 123',
      'data:image/png;base64,iVBORw0KGgo=',
      'data:image/jpeg;base64,/9j/',
      'Ref: 12',
      '',
    ]) {
      expect(unsafeLinkReason(ok)).toBeNull();
    }
  });

  it('refuses script, html and file links however they are spelled', () => {
    for (const bad of [
      'javascript:alert(1)',
      ' JAVASCRIPT:alert(1)',
      'java\tscript:alert(1)',
      'vbscript:msgbox(1)',
      'data:text/html,<script>alert(1)</script>',
      'data:image/svg+xml,<svg onload=alert(1)>',
      'file:///etc/passwd',
    ]) {
      expect(unsafeLinkReason(bad)).not.toBeNull();
    }
  });

  it('checks link fields at any depth and in lists', () => {
    expect(() => body({ fileUrl: 'javascript:alert(1)' })).toThrow(BadRequestException);
    expect(() => body({ documents: [{ documentUrl: 'javascript:x' }] })).toThrow(
      'documents[0].documentUrl',
    );
    expect(() => body({ linkedIn: 'javascript:x' })).toThrow(BadRequestException);
    expect(() => body({ website: 'vbscript:x' })).toThrow(BadRequestException);
    expect(() => body({ attachmentUrls: ['https://a', 'javascript:x'] })).toThrow(
      'attachmentUrls[1]',
    );
    expect(() => body([{ imageUrl: 'data:text/html,x' }])).toThrow(BadRequestException);
  });

  it('leaves other text alone', () => {
    const ok = {
      description: 'javascript: is a language',
      fileUrl: '/api/v1/x',
      nested: { note: 'data:foo' },
    };
    expect(body(ok)).toBe(ok);
  });

  it('checks a single link read with @Body(name)', () => {
    expect(() => pipe.transform('javascript:x', { type: 'body', data: 'url' } as any)).toThrow(
      BadRequestException,
    );
    expect(pipe.transform('javascript:x', { type: 'body', data: 'note' } as any)).toBe(
      'javascript:x',
    );
    expect(pipe.transform({ fileUrl: 'javascript:x' }, { type: 'query' } as any)).toEqual({
      fileUrl: 'javascript:x',
    });
  });
});
