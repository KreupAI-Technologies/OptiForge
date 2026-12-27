import { DocLine, keptDetails } from './lines';

const saved = { itemId: 'i', itemCode: 'A', bomId: 'b', specifications: 'Matt finish', deliveryDate: '2027-01-05', notes: 'n' };
const line = (productCode: string) => ({ productCode, saved }) as unknown as DocLine;

test('a saved line keeps its BOM, specifications, delivery date and notes', () => {
  expect(keptDetails(line('A'))).toEqual({ itemId: 'i', bomId: 'b', specifications: 'Matt finish', deliveryDate: '2027-01-05', notes: 'n' });
});

test('another product does not take over the BOM and specifications', () => {
  expect(keptDetails(line('B'))).toEqual({ deliveryDate: '2027-01-05', notes: 'n' });
});
