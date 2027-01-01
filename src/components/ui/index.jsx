import { X } from 'lucide-react';
import { useEffect } from 'react';
import { cn, colorFromString, getInitials } from '../../utils/format';

export function Logo({ size = 'md', showWordmark = true, className = '' }) {
  const dim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg className={dim} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="9" fill="#0f766e" />
        <rect x="8.5" y="9" width="11.5" height="11.5" rx="3" stroke="#ffffff" strokeWidth="2.3" />
        <rect x="16" y="15.5" width="11.5" height="11.5" rx="3" stroke="#99f6e4" strokeWidth="2.3" />
      </svg>
      {showWordmark && (
        <span
          className={cn(
            'font-display font-bold tracking-tight text-ink',
            size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-xl' : 'text-[17px]'
          )}
        >
          Sync<span className="text-brand">Space</span>
        </span>
      )}
    </span>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  disabled = false,
  type = 'button',
  ...props
}) {
  const variants = {
    primary: 'bg-brand text-brand-ink hover:bg-brand-hover border border-transparent shadow-soft',
    secondary: 'bg-surface text-ink border border-line hover:bg-subtle',
    ghost: 'bg-transparent text-ink-secondary hover:bg-subtle hover:text-ink border border-transparent',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 border border-transparent',
    dangerSoft: 'bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200/70 dark:border-rose-900/60',
  };
  const sizes = {
    sm: 'text-xs px-2.5 py-1.5 rounded-md gap-1.5',
    md: 'text-sm px-3.5 py-2 rounded-lg gap-2',
    lg: 'text-sm px-5 py-2.5 rounded-lg gap-2 font-semibold',
    icon: 'p-2 rounded-lg',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap',
        variants[variant] || variants.primary,
        sizes[size] || sizes.md,
        className
      )}
      {...props}
    >
      {loading && (
        <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
      )}
      {children}
    </button>
  );
}

export function Input({ label, error, hint, className = '', id, ...props }) {
  const inputId = id || props.name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-ink-secondary">
          {label}
        </label>
      )}
      <input id={inputId} className={cn('input-field', error && 'border-rose-500', className)} {...props} />
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      {!error && hint && <p className="text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

export function Textarea({ label, error, className = '', id, ...props }) {
  const inputId = id || props.name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-ink-secondary">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        className={cn('input-field resize-y min-h-[84px]', error && 'border-rose-500', className)}
        {...props}
      />
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}

export function Avatar({ user, name, src, size = 'md', online, className = '' }) {
  const displayName = name || user?.name || '?';
  const avatarSrc = src ?? user?.avatarUrl;
  const sizes = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-9 h-9 text-xs',
    lg: 'w-12 h-12 text-sm',
    xl: 'w-16 h-16 text-lg',
  };
  const dotSizes = {
    xs: 'w-1.5 h-1.5',
    sm: 'w-2 h-2',
    md: 'w-2.5 h-2.5',
    lg: 'w-3 h-3',
    xl: 'w-3.5 h-3.5',
  };

  return (
    <span className={cn('relative inline-flex shrink-0 rounded-full', sizes[size] || sizes.md, className)}>
      {avatarSrc ? (
        <img
          src={avatarSrc}
          alt={displayName}
          className="w-full h-full rounded-full object-cover border border-line"
        />
      ) : (
        <span
          className="w-full h-full rounded-full flex items-center justify-center font-semibold text-white select-none"
          style={{ backgroundColor: colorFromString(displayName) }}
        >
          {getInitials(displayName)}
        </span>
      )}
      {typeof online === 'boolean' && (
        <span
          className={cn(
            'absolute bottom-0 right-0 rounded-full ring-2 ring-surface',
            dotSizes[size] || dotSizes.md,
            online ? 'bg-emerald-500' : 'bg-slate-400'
          )}
          title={online ? 'Online' : 'Offline'}
        />
      )}
    </span>
  );
}

export function Badge({ children, className = '' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wide',
        className
      )}
    >
      {children}
    </span>
  );
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className={cn('w-full bg-surface border border-line rounded-xl shadow-modal animate-fade-up overflow-hidden', maxWidth)}>
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
          <div>
            <h2 className="text-base font-bold text-ink">{title}</h2>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={cn('animate-pulse rounded-md bg-subtle', className)} />;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="surface-card py-12 px-6 text-center flex flex-col items-center justify-center">
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-brand-soft text-brand flex items-center justify-center mb-3.5">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description && <p className="text-xs text-ink-muted mt-1 max-w-sm leading-relaxed">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
