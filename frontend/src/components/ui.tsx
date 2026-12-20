import React, { useEffect } from 'react';
import { X, AlertCircle, Loader2 } from 'lucide-react';

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium transition-colors rounded-[6px] focus:outline-none focus:ring-1 focus:ring-[#F4F4F4]/40 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap';

  const variants = {
    primary: 'bg-[#F4F4F4] text-[#080808] hover:bg-white border border-[#F4F4F4]',
    secondary: 'bg-[#101010] text-[#F4F4F4] hover:bg-[#1a1a1a] border border-[#282828]',
    ghost: 'bg-transparent text-[#A0A0A0] hover:text-[#F4F4F4] hover:bg-[#161616] border border-transparent',
    danger: 'bg-[#1a0f0f] text-[#e05252] hover:bg-[#241313] border border-[#4a2020]',
  };

  const sizes = {
    sm: 'h-8 px-3 text-[12px]',
    md: 'h-9 px-3.5 text-[13px]',
    lg: 'h-10 px-4 text-[13px]',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium text-[#A0A0A0]">
          {label}
          {required && <span className="text-[#e05252] ml-0.5">*</span>}
        </span>
        {hint && <span className="text-[11px] text-[#757575]">{hint}</span>}
      </div>
      {children}
      {error && <p className="text-[12px] text-[#e05252]">{error}</p>}
    </label>
  );
}

export const inputClass =
  'w-full h-9 px-3 rounded-[6px] bg-[#0c0c0c] border border-[#282828] text-[13px] text-[#F4F4F4] placeholder-[#5e5e5e] focus:outline-none focus:border-[#757575] transition-colors disabled:opacity-50';

export const selectClass =
  'w-full h-9 px-2.5 rounded-[6px] bg-[#0c0c0c] border border-[#282828] text-[13px] text-[#F4F4F4] focus:outline-none focus:border-[#757575] transition-colors disabled:opacity-50';

export function Input({ className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${inputClass} ${className}`} {...props} />;
}

export function Select({ className = '', ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${selectClass} ${className}`} {...props} />;
}

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full px-3 py-2 rounded-[6px] bg-[#0c0c0c] border border-[#282828] text-[13px] text-[#F4F4F4] placeholder-[#5e5e5e] focus:outline-none focus:border-[#757575] transition-colors ${className}`}
      {...props}
    />
  );
}

export function StatusTag({
  status,
  dotOnly = false,
}: {
  status: string;
  dotOnly?: boolean;
}) {
  const palette: Record<string, { text: string; dot: string; border: string; bg: string }> = {
    Clean: { text: 'text-[#34d399]', dot: 'bg-[#34d399]', border: 'border-[#1f4d3b]', bg: 'bg-[#0b1f18]' },
    Vacant: { text: 'text-[#A0A0A0]', dot: 'bg-[#757575]', border: 'border-[#282828]', bg: 'bg-[#121212]' },
    Occupied: { text: 'text-[#F4F4F4]', dot: 'bg-[#34d399]', border: 'border-[#333333]', bg: 'bg-[#161616]' },
    Dirty: { text: 'text-[#d99b26]', dot: 'bg-[#d97706]', border: 'border-[#473311]', bg: 'bg-[#191308]' },
    Maintenance: { text: 'text-[#e05252]', dot: 'bg-[#dc2626]', border: 'border-[#4a2020]', bg: 'bg-[#190d0d]' },
    Reserved: { text: 'text-[#F4F4F4]', dot: 'bg-[#A0A0A0]', border: 'border-[#2e2e2e]', bg: 'bg-[#141414]' },
    'Checked In': { text: 'text-[#34d399]', dot: 'bg-[#34d399]', border: 'border-[#1f4d3b]', bg: 'bg-[#0b1f18]' },
    'Checked Out': { text: 'text-[#A0A0A0]', dot: 'bg-[#757575]', border: 'border-[#282828]', bg: 'bg-[#121212]' },
    Cancelled: { text: 'text-[#e05252]', dot: 'bg-[#dc2626]', border: 'border-[#4a2020]', bg: 'bg-[#190d0d]' },
    Paid: { text: 'text-[#34d399]', dot: 'bg-[#34d399]', border: 'border-[#1f4d3b]', bg: 'bg-[#0b1f18]' },
    Partial: { text: 'text-[#d99b26]', dot: 'bg-[#d97706]', border: 'border-[#473311]', bg: 'bg-[#191308]' },
    Unpaid: { text: 'text-[#e05252]', dot: 'bg-[#dc2626]', border: 'border-[#4a2020]', bg: 'bg-[#190d0d]' },
    ADMIN: { text: 'text-[#F4F4F4]', dot: 'bg-[#34d399]', border: 'border-[#2e2e2e]', bg: 'bg-[#161616]' },
    RECEPTIONIST: { text: 'text-[#A0A0A0]', dot: 'bg-[#757575]', border: 'border-[#282828]', bg: 'bg-[#121212]' },
  };

  const p = palette[status] || palette.Vacant;
  if (dotOnly) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-[#A0A0A0]">
        <span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />
        {status}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border text-[11px] font-medium whitespace-nowrap ${p.text} ${p.border} ${p.bg}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />
      {status}
    </span>
  );
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  noPadding = false,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}) {
  return (
    <section
      className={`bg-[#101010] border border-[#282828] rounded-[6px] overflow-hidden ${className}`}
    >
      {(title || action) && (
        <div className="px-5 py-3.5 border-b border-[#1f1f1f] flex items-center justify-between gap-4">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[13px] font-medium text-[#F4F4F4] tracking-[-0.01em] truncate">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-[12px] text-[#757575] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 px-4 py-3 rounded-[6px] bg-[#190d0d] border border-[#4a2020] text-[#e05252] text-[13px]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="text-[12px] font-medium text-[#F4F4F4] hover:underline shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Loading records...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-[#757575] text-[13px]">
      <Loader2 className="w-4 h-4 animate-spin" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center">
      <p className="text-[14px] font-medium text-[#F4F4F4]">{title}</p>
      <p className="text-[13px] text-[#757575] mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 w-full ${maxWidth} bg-[#101010] border border-[#282828] rounded-[6px] max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="px-5 py-4 border-b border-[#1f1f1f] flex items-start justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold text-[#F4F4F4] tracking-[-0.01em]">{title}</h3>
            {subtitle && <p className="text-[12px] text-[#757575] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#757575] hover:text-[#F4F4F4] rounded-[4px] hover:bg-[#1a1a1a]"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-[13px] text-[#A0A0A0] leading-relaxed">{message}</p>
      <div className="mt-5 flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Processing...' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
