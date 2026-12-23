import { searchPages } from './menu-search';

const menu = [
  { id: 'd', name: 'Dashboard', href: '/dashboard' },
  {
    id: 's',
    name: 'Sales',
    href: '/sales',
    subItems: [
      { id: 'o', name: 'Orders', href: '/sales/orders', description: 'Customer orders' },
      { id: 'q', name: 'Quotations', href: '/sales/quotes', description: 'Offers before an order' },
    ],
  },
  { id: 'g', name: 'Order group', href: '#' },
  { id: 'f', name: 'Finance', href: '/finance', permission: 'FINANCE_VIEW', subItems: [{ id: 'p', name: 'Order invoices', href: '/finance/invoices' }] },
];

describe('searchPages', () => {
  it('puts name matches before matches in the description', () => {
    expect(searchPages(menu, 'order').map((h) => h.href)).toEqual(['/sales/orders', '/finance/invoices', '/sales/quotes']);
  });

  it('matches words across the menu path and shows it', () => {
    expect(searchPages(menu, 'sales quot')).toEqual([{ name: 'Quotations', href: '/sales/quotes', path: 'Sales' }]);
  });

  it('leaves out what the user may not open, and everything below it', () => {
    expect(searchPages(menu, 'invoices', (p) => !p)).toEqual([]);
    expect(searchPages(menu, '  ')).toEqual([]);
  });
});
