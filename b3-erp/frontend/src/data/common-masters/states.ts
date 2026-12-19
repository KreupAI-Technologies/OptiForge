export interface State {
  id: string;
  code: string;
  name: string;
  countryCode: string;
  countryName: string;
  zone?: string;
  isUT: boolean;
  isActive: boolean;
  stateGSTCode?: string;
  createdAt: string;
  updatedAt: string;
}
