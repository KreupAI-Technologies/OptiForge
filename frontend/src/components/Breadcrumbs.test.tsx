import { render, screen } from '@testing-library/react';
import Breadcrumbs from './Breadcrumbs';

jest.mock('next/navigation', () => ({ usePathname: () => '/production/bom/edit/4ea76f58-b8b6-4134-8c85-e452e8e7ddf4' }));

it('links the parts of the path that have a page, and shows the others as text', () => {
  render(<Breadcrumbs />);
  expect(screen.getByRole('link', { name: 'BOM' })).toHaveAttribute('href', '/production/bom');
  expect(screen.getByText('Edit')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
});
