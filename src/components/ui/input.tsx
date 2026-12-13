import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const fieldClasses =
  'w-full min-w-0 max-w-full rounded-md border border-input bg-card px-3 text-sm [&[type=date]]:appearance-none [&[type=date]]:text-left [&::-webkit-date-and-time-value]:text-left outline-none transition-shadow placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive';

function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn(fieldClasses, 'h-9', className)} {...props} />;
}

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldClasses, 'min-h-20 py-2', className)} {...props} />;
}

/** Native select with the arrow swapped for the same icon as the other fields (ChevronDown 16px). */
function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className="relative w-full">
      <select className={cn(fieldClasses, 'h-9 appearance-none pr-9', className)} {...props}>
        {children}
      </select>
      <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
    </div>
  );
}

function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return <label className={cn('text-[13px] font-medium', className)} {...props} />;
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-destructive text-[13px]">{message}</p> : null;
}

/** Label + control + error/hint, stacked. */
function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  /** Shows the red asterisk (and an accessible "obrigatório"). */
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && (
          <>
            <span aria-hidden className="text-destructive ml-0.5">
              *
            </span>
            <span className="sr-only"> (obrigatório)</span>
          </>
        )}
      </Label>
      {children}
      {hint && !error && <p className="text-muted-foreground text-xs">{hint}</p>}
      <FieldError message={error} />
    </div>
  );
}

/** Legend explaining the red asterisk; put it once per form. */
function RequiredLegend({ className }: { className?: string }) {
  return (
    <p className={cn('text-muted-foreground text-xs', className)}>
      <span aria-hidden className="text-destructive">
        *
      </span>{' '}
      Campo obrigatório
    </p>
  );
}

/** "123/250" under a long text field; turns amber near the limit. */
function CharCount({ value, max, className }: { value: string; max: number; className?: string }) {
  const near = value.length >= max * 0.9;
  return (
    <p
      className={cn(
        'text-right text-xs tabular-nums',
        near ? 'text-warning' : 'text-muted-foreground',
        className,
      )}
    >
      {value.length}/{max}
    </p>
  );
}

export { Input, Textarea, CharCount, Select, Label, FieldError, Field, RequiredLegend };
