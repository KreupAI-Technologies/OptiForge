// toast() for code outside React's context too. ToastBridge, in the root layout, shows the messages.

type ToastVariant = 'default' | 'destructive' | 'success';

interface ToastOptions {
  title?: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

// Store toast display function globally
let toastDisplayFn: ((options: ToastOptions) => void) | null = null;

export function setToastDisplay(fn: ((options: ToastOptions) => void) | null) {
  toastDisplayFn = fn;
}

export function toast(options: ToastOptions) {
  if (toastDisplayFn) {
    toastDisplayFn(options);
  } else {
    // Fallback to console if toast system not initialized
    console.log('Toast:', options.title, options.description);

    // Also show a simple browser alert for critical errors
    if (options.variant === 'destructive') {
      alert([options.title, options.description].filter(Boolean).join(': '));
    }
  }
}

// React hook
export function useToast() {
  return { toast };
}
