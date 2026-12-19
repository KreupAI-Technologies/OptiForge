export interface UOMConversion {
  id: string;
  conversionCode: string;
  fromUOM: string;
  toUOM: string;
  conversionFactor: number;
  category: 'weight' | 'length' | 'volume' | 'area' | 'quantity' | 'time' | 'temperature';
  isReversible: boolean;
  formula: string;
  description: string;
  examples: string;
  isActive: boolean;
  lastUpdated: string;
  usageCount: number;
}

export function getCategoryDisplayName(category: string): string {
  const names: Record<string, string> = {
    weight: 'Weight',
    length: 'Length',
    volume: 'Volume',
    area: 'Area',
    quantity: 'Quantity',
    time: 'Time',
    temperature: 'Temperature'
  };
  return names[category] || category;
}
