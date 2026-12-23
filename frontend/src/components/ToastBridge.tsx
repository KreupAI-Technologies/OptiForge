'use client';

import { useEffect } from 'react';
import { useToast } from '@/components/ui/toast';
import { setToastDisplay } from '@/hooks/use-toast';

const VARIANTS = { default: 'info', destructive: 'error', success: 'success' } as const;

/** Shows what `toast()` from `@/hooks/use-toast` is given. Mounted once, in the root layout. */
export function ToastBridge() {
  const { addToast } = useToast();

  useEffect(() => {
    setToastDisplay(({ title, description, variant = 'default', duration }) =>
      addToast({
        title: title ?? description ?? '',
        message: title ? description : undefined,
        variant: VARIANTS[variant],
        duration,
      }),
    );
    return () => setToastDisplay(null);
  }, [addToast]);

  return null;
}
