import { fromBoqTemplate, toSections, type BoqTemplateItem } from './boq-template';

const line = (
  itemCode: string,
  category: string,
  quantity: number,
  rate: number
): BoqTemplateItem => ({
  id: '0-0',
  itemCode,
  description: `Item ${itemCode}`,
  category,
  unit: 'nos',
  quantity,
  rate,
  amount: quantity * rate,
  specifications: '',
});

describe('BOQ template lines', () => {
  it('groups lines by category, in the order they were typed', () => {
    const sections = toSections([
      line('A', 'Cooking', 2, 10),
      line('B', 'Exhaust', 1, 5),
      line('C', 'Cooking', 1, 1),
    ]);
    expect(sections.map((s) => [s.sectionName, s.items.map((i) => i.itemNumber)])).toEqual([
      ['Cooking', ['A', 'C']],
      ['Exhaust', ['B']],
    ]);
  });

  it('reads back the same lines with the total', () => {
    const items = [line('A', 'Cooking', 2, 10)];
    expect(fromBoqTemplate({ name: 'Hotel kitchen', sections: toSections(items) })).toMatchObject({
      name: 'Hotel kitchen',
      items,
      estimatedValue: 20,
    });
  });
});
