import { act, render, screen } from '@testing-library/react';
import { ToastBridge } from './ToastBridge';
import { ToastProvider } from './ui/toast';
import { toast } from '@/hooks/use-toast';

describe('ToastBridge', () => {
  beforeEach(() => {
    render(
      <ToastProvider>
        <ToastBridge />
      </ToastProvider>,
    );
  });

  it('shows what toast() is given', () => {
    act(() => toast({ title: 'Booking created', description: 'BK-1 was created', variant: 'success' }));
    expect(screen.getByRole('status')).toHaveTextContent('Booking created');
    expect(screen.getByRole('status')).toHaveTextContent('BK-1 was created');
  });

  it('announces a failure as an alert', () => {
    act(() => toast({ title: 'Choose the customer first', variant: 'destructive' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/^Choose the customer first$/);
  });

  it('shows a description that came without a title', () => {
    act(() => toast({ description: 'Saved' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });
});
