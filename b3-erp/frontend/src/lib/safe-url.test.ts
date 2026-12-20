import { openUrl, safeUrl } from './safe-url';

describe('safeUrl', () => {
  it('keeps app paths, http(s), mailto and tel', () => {
    expect(safeUrl('/api/v1/attachments/1/download')).toBe('/api/v1/attachments/1/download');
    expect(safeUrl('https://example.com/a.pdf')).toBe('https://example.com/a.pdf');
    expect(safeUrl('http://example.com')).toBe('http://example.com');
    expect(safeUrl('mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(safeUrl('tel:+91123')).toBe('tel:+91123');
    expect(safeUrl('reports/a.pdf')).toBe('reports/a.pdf');
  });

  it('refuses script and data links, however they are spelled', () => {
    for (const bad of [
      'javascript:alert(1)',
      ' JavaScript:alert(1)',
      'java\tscript:alert(1)',
      'java\nscript:alert(1)',
      'vbscript:msgbox(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
    ]) {
      expect(safeUrl(bad)).toBeNull();
    }
    expect(safeUrl('')).toBeNull();
    expect(safeUrl(null)).toBeNull();
  });
});

describe('openUrl', () => {
  const open = jest.fn();
  beforeEach(() => {
    open.mockReset();
    (window as any).open = open;
  });

  it('does not open an unsafe link', () => {
    expect(openUrl('javascript:alert(1)')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('opens other sites without an opener', () => {
    openUrl('https://example.com/x.pdf');
    expect(open).toHaveBeenCalledWith('https://example.com/x.pdf', '_blank', 'noopener,noreferrer');
  });

  it('opens app paths as asked', () => {
    openUrl('/api/v1/attachments/1/download', '_self');
    expect(open).toHaveBeenCalledWith('/api/v1/attachments/1/download', '_self', undefined);
  });
});
