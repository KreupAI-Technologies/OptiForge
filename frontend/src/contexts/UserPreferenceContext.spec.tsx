import { act, render, screen } from '@testing-library/react';
import { ItAdminService } from '@/services/it-admin.service';
import { APPEARANCE_STORAGE_KEY, UserPreferenceProvider, useUserPreference } from './UserPreferenceContext';

let path = '/login';
jest.mock('next/navigation', () => ({ usePathname: () => path }));
jest.mock('@/services/it-admin.service', () => ({
  ItAdminService: { getMySetting: jest.fn(), setMySetting: jest.fn() },
}));

const Shown = () => {
  const { preferences } = useUserPreference();
  return <p>{`${preferences.palette} ${preferences.density}`}</p>;
};
const app = () => (
  <UserPreferenceProvider>
    <Shown />
  </UserPreferenceProvider>
);

describe('UserPreferenceProvider', () => {
  it("loads the account's look after signing in, in place of the last user's", async () => {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify({ palette: 'ice', density: 'comfortable' }));
    (ItAdminService.getMySetting as jest.Mock).mockResolvedValue({ value: { palette: 'teal' } });
    const view = render(app());
    expect(screen.getByText('ice comfortable')).toBeInTheDocument();
    expect(ItAdminService.getMySetting).not.toHaveBeenCalled();

    path = '/dashboard';
    await act(async () => view.rerender(app()));
    expect(screen.getByText('teal compact')).toBeInTheDocument();
  });
});
