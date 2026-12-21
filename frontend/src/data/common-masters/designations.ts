export interface Designation {
  id: string;
  code: string;
  name: string;
  level: number;
  grade: string;
  department: string;
  parentDesignation?: string;
  reportingTo?: string;
  isActive: boolean;
  minSalary?: number;
  maxSalary?: number;
  headCount?: number;
  createdAt: string;
  updatedAt: string;
}
