import { fireEvent, render, screen } from '@testing-library/react';
import { DataGrid } from './DataGrid';
import { nodeText } from './cell-text';
import { documentCsv, documentHtml, makeDocument } from './export';
import { checkRows, matchHeadings, type ImportField } from './import-rows';
import { applyOrder, layoutKey, moveId } from './useGridLayout';
import { inferKind, matchesFilter, parseDate, parseNumber } from './values';

jest.mock('next/navigation', () => ({ usePathname: () => '/sales/orders' }));

const ORDERS = [
  { id: 1, no: 'SO-10', customer: 'Grand Hyatt', amount: '₹2,40,000', status: 'Open' },
  { id: 2, no: 'SO-9', customer: 'AutoParts', amount: '₹56,000', status: 'Closed' },
  { id: 3, no: 'SO-11', customer: 'BuildCorp', amount: '-', status: 'Open' },
];

function Orders({ rows = ORDERS, open }: { rows?: typeof ORDERS; open?: number }) {
  return (
    <DataGrid>
      <thead>
        <tr>
          <th><input type="checkbox" aria-label="all" readOnly checked={false} /></th>
          <th>Order</th>
          <th>Customer</th>
          <th>Amount</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((o) => (
          <>
            <tr key={o.id}>
              <td><input type="checkbox" aria-label={o.no} readOnly checked={false} /></td>
              <td>{o.no}</td>
              <td><div>{o.customer}</div><div>Net 30</div></td>
              <td>{o.amount}</td>
              <td>{o.status}</td>
              <td><button>View</button></td>
            </tr>
            {open === o.id && (
              <tr key={`${o.id}-d`}><td colSpan={6}>Detail of {o.no}</td></tr>
            )}
          </>
        ))}
      </tbody>
      <tfoot>
        <tr><td colSpan={3}>Total</td><td>₹2,96,000</td><td colSpan={2} /></tr>
      </tfoot>
    </DataGrid>
  );
}

const column = (n: number) =>
  Array.from(document.querySelectorAll('tbody tr')).map((r) => (r as HTMLTableRowElement).cells[n]?.textContent);

beforeEach(() => localStorage.clear());

describe('DataGrid', () => {
  it('sorts by the number in the cell, with empty cells last both ways', () => {
    render(<Orders />);
    const amount = screen.getByRole('button', { name: 'Amount' });
    fireEvent.click(amount);
    expect(column(1)).toEqual(['SO-9', 'SO-10', 'SO-11']);
    fireEvent.click(amount);
    expect(column(1)).toEqual(['SO-10', 'SO-9', 'SO-11']);
    fireEvent.click(amount);
    expect(column(1)).toEqual(['SO-10', 'SO-9', 'SO-11'].sort((a, b) => ORDERS.findIndex((o) => o.no === a) - ORDERS.findIndex((o) => o.no === b)));
  });

  it('keeps an opened detail row under its own row', () => {
    render(<Orders open={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Order' }));
    const texts = Array.from(document.querySelectorAll('tbody tr')).map((r) => r.textContent);
    expect(texts[0]).toContain('SO-9');
    expect(texts[1]).toBe('Detail of SO-9');
  });

  it('filters a column by picking values and says how many rows are left', () => {
    render(<Orders />);
    fireEvent.click(screen.getByRole('button', { name: 'Filter Status' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Closed/ }));
    expect(column(1)).toEqual(['SO-9']);
    expect(screen.getByText('1 of 3 rows')).toBeInTheDocument();
    // The totals cover all rows, so they are not shown under a part of them.
    expect(document.querySelector('tfoot')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter on Status', hidden: true }));
    expect(screen.getByText('3 rows')).toBeInTheDocument();
  });

  it('moves and hides columns, refits the total line, and remembers it', () => {
    const first = render(<Orders />);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Customer earlier' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Status' }));
    const heads = () => Array.from(document.querySelectorAll('thead th')).map((h) => h.textContent);
    expect(heads()).toEqual(['', 'Customer', 'Order', 'Amount', 'Actions']);
    expect(column(1)[0]).toBe('Grand HyattNet 30');
    const foot = document.querySelector('tfoot tr') as HTMLTableRowElement;
    expect(Array.from(foot.cells).map((c) => [c.textContent, c.colSpan])).toEqual([['Total', 3], ['₹2,96,000', 1], ['', 1]]);
    first.unmount();
    render(<Orders />);
    expect(heads()).toEqual(['', 'Customer', 'Order', 'Amount', 'Actions']);
  });

  it('reorders columns by dragging a heading', () => {
    render(<Orders />);
    const head = (name: string) => screen.getByRole('button', { name }).closest('th')!;
    const dataTransfer = { setData: jest.fn(), effectAllowed: '' };
    fireEvent.dragStart(head('Status'), { dataTransfer });
    fireEvent.dragOver(head('Order'), { dataTransfer, clientX: -5 });
    fireEvent.drop(head('Order'), { dataTransfer });
    expect(Array.from(document.querySelectorAll('thead th')).map((h) => h.textContent)).toEqual([
      '', 'Status', 'Order', 'Customer', 'Amount', 'Actions',
    ]);
  });

  it('pages long lists and searches all of them', () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({ ...ORDERS[0], id: i, no: `SO-${i}`, customer: `Customer ${i}` }));
    render(<Orders rows={rows} />);
    expect(column(1)).toHaveLength(25);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(column(1)[0]).toBe('SO-25');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'customer 59' } });
    expect(column(1)).toEqual(['SO-59']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nothing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(column(1)).toHaveLength(25);
  });

  it('leaves messages and sorting done by the page alone', () => {
    const onSort = jest.fn();
    render(
      <DataGrid>
        <thead><tr><th onClick={onSort}>Name</th><th>Code</th></tr></thead>
        <tbody><tr><td colSpan={2}>Loading…</td></tr></tbody>
      </DataGrid>,
    );
    expect(screen.getByText('Loading…')).toHaveAttribute('colspan', '2');
    fireEvent.click(screen.getByText('Name'));
    expect(onSort).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument();
  });

  it('still draws a table it cannot take apart, with export', () => {
    const Row = () => <tr><td>1</td><td>2</td></tr>;
    render(
      <DataGrid>
        <thead><tr><th>A</th><th>B</th></tr></thead>
        <tbody><Row /></tbody>
      </DataGrid>,
    );
    expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });
});

describe('reading cells', () => {
  it('reads nested text, components and data-value', () => {
    const Badge = ({ status }: { status: string }) => <i>{status}</i>;
    expect(nodeText(<td><p>INV-1</p><p>Net  30</p></td>)).toBe('INV-1 · Net 30');
    expect(nodeText(<td><Badge status="in_progress" /></td>)).toBe('In progress');
    expect(nodeText(<td data-value="42"><b>x</b></td>)).toBe('42');
  });

  it('reads numbers and dates as they are written in the app', () => {
    expect(['₹2,40,000', '($1,200.50)', '-3.5%', '3.4M', '28 PCS', '-₹500'].map(parseNumber)).toEqual([
      240000, -1200.5, -3.5, 3400000, 28, -500,
    ]);
    expect(['SO-10', '000123', '12/05/2026', ''].map(parseNumber)).toEqual([null, null, null, null]);
    expect(['2026-12-01', '01/12/2026', '1 Dec 2026', 'Dec 1, 2026', '31/31/2026'].map(parseDate)).toEqual([
      '2026-12-01', '2026-12-01', '2026-12-01', '2026-12-01', null,
    ]);
    expect(inferKind(['1', '2,000', '-'])).toBe('number');
    expect(inferKind(['2026-01-01', ''])).toBe('date');
  });

  it('filters by range', () => {
    expect(matchesFilter('₹500', '', { kind: 'number', min: 100, max: 500 })).toBe(true);
    expect(matchesFilter('-', '', { kind: 'number', min: 100 })).toBe(false);
    expect(matchesFilter('05/12/2026', '', { kind: 'date', from: '2026-12-05', to: '2026-12-05' })).toBe(true);
  });
});

describe('layout', () => {
  it('keeps the saved order when the page gains a column', () => {
    expect(applyOrder(['a', 'b', 'c', 'd'], ['c', 'a', 'gone'])).toEqual(['c', 'a', 'b', 'd']);
    expect(moveId(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
    expect(layoutKey('/sales/orders/42', ['a'])).toBe('of-grid:/sales/orders/:id:a');
  });
});

describe('export', () => {
  const doc = makeDocument('Orders', ['Order', 'Amount'], [['=cmd()', '1,200'], ['<b>x</b>', '5']]);

  it('writes CSV that a spreadsheet will not run', () => {
    expect(documentCsv(doc)).toBe('Order,Amount\n\'=cmd(),"1,200"\n<b>x</b>,5');
  });

  it('escapes values in the printed page and lines up numbers', () => {
    const html = documentHtml(doc, 'portrait');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('<td class="n">5</td>');
  });
});

describe('import', () => {
  const fields: ImportField[] = [
    { key: 'name', label: 'Customer name', required: true },
    { key: 'creditLimit', label: 'Credit limit', kind: 'number' },
    { key: 'type', label: 'Type', kind: 'choice', choices: ['B2B', 'B2C'] },
  ];

  it('matches headings and reports what is wrong with each row', () => {
    const map = matchHeadings(fields, ['Type', 'credit_limit', 'Name']);
    expect(map).toEqual({ name: 'Name', creditLimit: 'credit_limit', type: 'Type' });
    const rows = checkRows(fields, map, [
      { Name: 'Acme', credit_limit: '₹50,000', Type: 'b2b' },
      { Name: '', credit_limit: 'lots', Type: 'other' },
    ]);
    expect(rows[0]).toEqual({ line: 2, record: { name: 'Acme', creditLimit: 50000, type: 'B2B' }, problems: [] });
    expect(rows[1].problems).toHaveLength(3);
  });
});
