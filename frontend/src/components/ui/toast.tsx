import * as React from 'react';
import * as ToastPrimitive from '@radix-ui/react-toast';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

const TONE_STYLES: Record<ToastTone, { icon: React.ElementType; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-pine-600' },
  error: { icon: AlertCircle, className: 'text-danger-500' },
  info: { icon: Info, className: 'text-sky-600' },
};

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <ToastPrimitive.Provider swipeDirection="right" duration={5000}>
      {toasts.map((toast) => {
        const { icon: Icon, className } = TONE_STYLES[toast.tone];
        return (
          <ToastPrimitive.Root
            key={toast.id}
            onOpenChange={(open) => !open && onDismiss(toast.id)}
            className={cn(
              'flex items-start gap-3 rounded-card border border-line bg-white p-4 shadow-raised',
              'data-[state=open]:animate-slide-up',
            )}
          >
            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', className)} aria-hidden />
            <div className="flex-1 space-y-0.5">
              <ToastPrimitive.Title className="text-sm font-medium text-ink">
                {toast.title}
              </ToastPrimitive.Title>
              {toast.description && (
                <ToastPrimitive.Description className="text-xs text-ink-muted">
                  {toast.description}
                </ToastPrimitive.Description>
              )}
            </div>
            <ToastPrimitive.Close className="text-ink-faint transition-colors hover:text-ink" aria-label="Dismiss">
              <X className="h-3.5 w-3.5" />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        );
      })}
      <ToastPrimitive.Viewport className="fixed bottom-0 right-0 z-[60] flex w-full max-w-sm flex-col gap-2 p-4" />
    </ToastPrimitive.Provider>
  );
}
