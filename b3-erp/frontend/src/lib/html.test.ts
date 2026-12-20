import { escapeHtml } from './html';

it('escapes markup in record values', () => {
  expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  expect(escapeHtml("O'Neil & Co")).toBe('O&#39;Neil &amp; Co');
  expect(escapeHtml(null)).toBe('');
  expect(escapeHtml(12.5)).toBe('12.5');
});
