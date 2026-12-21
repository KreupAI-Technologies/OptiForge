import { BadRequestException } from '@nestjs/common';
import { safeActionUrl } from '../../../src/modules/notifications/notifications.controller';

describe('notification links', () => {
  it('keeps in-app paths', () => {
    expect(safeActionUrl('/sales/orders/1')).toBe('/sales/orders/1');
    expect(safeActionUrl(undefined)).toBeUndefined();
    expect(safeActionUrl('')).toBeUndefined();
  });

  it('refuses links that leave the app', () => {
    for (const u of [
      'https://evil.example/login',
      '//evil.example',
      '/\\evil.example',
      'javascript:alert(1)',
      'sales/orders',
      '/a\r\nSet-Cookie: x=1',
    ]) {
      expect(() => safeActionUrl(u)).toThrow(BadRequestException);
    }
  });
});
