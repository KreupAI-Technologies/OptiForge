export interface Holiday {
  id: string;
  holidayCode: string;
  holidayName: string;
  date: string;
  holidayType: 'national' | 'regional' | 'festival' | 'restricted' | 'company';
  category: 'mandatory' | 'optional' | 'restricted';
  applicableLocations: string[];
  applicableFor: 'all' | 'office' | 'factory' | 'specific';
  description: string;
  isRecurring: boolean;
  year: number;
  dayOfWeek: string;
  isActive: boolean;
  notes?: string;
}

// Helper function to count holidays by type
export function getHolidayStats(rows: Holiday[]) {
  return {
    total: rows.length,
    national: rows.filter(h => h.holidayType === 'national').length,
    regional: rows.filter(h => h.holidayType === 'regional').length,
    festival: rows.filter(h => h.holidayType === 'festival').length,
    mandatory: rows.filter(h => h.category === 'mandatory').length,
    restricted: rows.filter(h => h.category === 'restricted').length
  };
}
