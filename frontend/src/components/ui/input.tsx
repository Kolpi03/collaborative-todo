import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        'flex h-9 w-full rounded-md border bg-white px-3 py-1 text-sm transition-colors',
        'placeholder:text-ink-faint disabled:cursor-not-allowed disabled:bg-paper disabled:opacity-60',
        invalid ? 'border-danger-500' : 'border-line hover:border-pine-200',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(({ className, invalid, ...props }, ref) => (
  <textarea
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(
      'flex min-h-[80px] w-full rounded-md border bg-white px-3 py-2 text-sm transition-colors',
      'placeholder:text-ink-faint disabled:cursor-not-allowed disabled:bg-paper disabled:opacity-60',
      invalid ? 'border-danger-500' : 'border-line hover:border-pine-200',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
