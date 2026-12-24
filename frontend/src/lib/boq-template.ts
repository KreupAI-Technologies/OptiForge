/** One line of a BOQ template as the screens show it. */
export interface BoqTemplateItem {
  id: string;
  itemCode: string;
  description: string;
  category: string;
  unit: string;
  quantity: number;
  rate: number;
  amount: number;
  specifications: string;
}

/** The API keeps lines in sections; the screens show one list with a category per line. */
export function toSections(items: BoqTemplateItem[]) {
  const names = [...new Set(items.map((item) => item.category || 'General'))];
  return names.map((sectionName, i) => ({
    sectionNumber: String(i + 1),
    sectionName,
    description: '',
    items: items
      .filter((item) => (item.category || 'General') === sectionName)
      .map((item) => ({
        itemNumber: item.itemCode,
        description: item.description,
        unit: item.unit,
        defaultQuantity: item.quantity,
        defaultRate: item.rate,
        specifications: item.specifications,
      })),
  }));
}

/** A saved template with its sections spread out into `items` and their total. */
export function fromBoqTemplate<T extends Record<string, any>>(row: T) {
  const items: BoqTemplateItem[] = (Array.isArray(row.sections) ? row.sections : []).flatMap(
    (section: any, s: number) =>
      (section.items ?? []).map((line: any, i: number) => {
        const quantity = Number(line.defaultQuantity ?? 0);
        const rate = Number(line.defaultRate ?? 0);
        return {
          id: `${s}-${i}`,
          itemCode: line.itemNumber ?? '',
          description: line.description ?? '',
          category: section.sectionName ?? '',
          unit: line.unit ?? 'nos',
          quantity,
          rate,
          amount: quantity * rate,
          specifications: line.specifications ?? '', currency: line.currency,
        };
      })
  );
  return { ...row, items, estimatedValue: items.reduce((sum, item) => sum + item.amount, 0) };
}
