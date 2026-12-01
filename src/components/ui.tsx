import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, X } from 'lucide-react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export type Tone = 'accent' | 'blue' | 'orange' | 'red' | 'purple' | 'teal' | 'yellow' | 'ink';

export const TONE_TEXT: Record<Tone, string> = {
  accent: 'text-accent',
  blue: 'text-blue',
  orange: 'text-orange',
  red: 'text-red',
  purple: 'text-purple',
  teal: 'text-teal',
  yellow: 'text-yellow',
  ink: 'text-ink',
};
export const TONE_SOFT: Record<Tone, string> = {
  accent: 'bg-accent-soft',
  blue: 'bg-blue-soft',
  orange: 'bg-orange-soft',
  red: 'bg-red-soft',
  purple: 'bg-purple-soft',
  teal: 'bg-blue-soft',
  yellow: 'bg-orange-soft',
  ink: 'bg-card2',
};
export const TONE_VAR: Record<Tone, string> = {
  accent: 'var(--accent)',
  blue: 'var(--blue)',
  orange: 'var(--orange)',
  red: 'var(--red)',
  purple: 'var(--purple)',
  teal: 'var(--teal)',
  yellow: 'var(--yellow)',
  ink: 'var(--ink)',
};

/* ---------------- Button ---------------- */
type Variant = 'primary' | 'secondary' | 'tinted' | 'ghost' | 'danger' | 'plain';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent font-semibold',
  secondary: 'bg-card2 text-ink font-medium',
  tinted: 'bg-accent-soft text-accent font-semibold',
  ghost: 'text-accent font-medium hover-tint',
  danger: 'bg-red-soft text-red font-semibold',
  plain: 'text-ink font-medium hover-tint',
};
const SIZE = {
  sm: 'h-9 px-3.5 text-[14px] rounded-[11px] gap-1.5',
  md: 'h-11 px-4 text-[15px] rounded-[13px] gap-2',
  lg: 'h-[54px] px-5 text-[17px] rounded-[16px] gap-2',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: keyof typeof SIZE;
  block?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({ variant = 'primary', size = 'md', block, loading, icon, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'press inline-flex select-none items-center justify-center whitespace-nowrap disabled:opacity-40',
        VARIANT[variant],
        SIZE[size],
        block && 'w-full',
        className,
      )}
    >
      {loading ? <Loader2 className="size-[18px] animate-spin-slow" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  tone = 'plain',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'plain' | 'filled' | 'accent' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'press inline-flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40',
        tone === 'plain' && 'text-ink2 hover-tint',
        tone === 'filled' && 'bg-card2 text-ink',
        tone === 'accent' && 'bg-accent-soft text-accent',
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ---------------- Surfaces ---------------- */
export function Card({ className, children, as: As = 'section', ...rest }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' } & Record<string, unknown>) {
  return (
    <As className={cx('rounded-[22px] bg-card p-4 sm:p-5', className)} {...rest}>
      {children}
    </As>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-2 flex min-h-8 items-center justify-between gap-3 px-1', className)}>
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink2">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
}) {
  return (
    <header className="pt-safe mb-4 sm:mb-6">
      {back && (
        <Link to={back.to} className="press -ml-2 mt-2 inline-flex h-10 items-center gap-0.5 rounded-xl px-2 text-[15px] font-medium text-accent hover-tint">
          <ChevronLeft className="size-5" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className={cx('flex items-end justify-between gap-3', back ? 'mt-1' : 'mt-4 sm:mt-8')}>
        <div className="min-w-0">
          {subtitle && <p className="text-[13px] font-semibold uppercase tracking-wide text-ink2">{subtitle}</p>}
          <h1 className="line-clamp-2 text-[28px] font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-[34px]">{title}</h1>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
    </header>
  );
}

/* ---------------- Inputs ---------------- */
export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  size = 'md',
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('flex rounded-[13px] bg-card2 p-1', className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'press flex-1 truncate rounded-[10px] px-2 font-medium transition-colors',
              size === 'sm' ? 'h-8 text-[13px]' : 'h-9 text-[14px]',
              on ? 'bg-card3 text-ink shadow-sm light:bg-card' : 'text-ink2',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({
  selected,
  onClick,
  children,
  tone = 'accent',
  className,
  icon,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  tone?: Tone;
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium transition-colors',
        selected ? cx(TONE_SOFT[tone], TONE_TEXT[tone]) : 'bg-card2 text-ink2',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function Badge({ tone = 'ink', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold', TONE_SOFT[tone], TONE_TEXT[tone], className)}>
      {children}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  icon,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center gap-3 py-1.5">
      {icon && <span className="text-ink2">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px]">{label}</span>
        {description && <span className="block text-[13px] text-ink2">{description}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input id={id} type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-[31px] w-[51px] rounded-full bg-card3 transition-colors duration-200 peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-blue" />
        <span className="absolute left-[2px] top-[2px] size-[27px] rounded-full bg-white shadow transition-transform duration-300 ease-[var(--ease-spring)] peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  format,
  label,
  size = 'md',
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => ReactNode;
  label: string;
  size?: 'md' | 'lg';
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)));
  const big = size === 'lg';
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <IconButton label={`Decrease ${label}`} tone="filled" onClick={() => set(value - step)} disabled={value <= min} className={big ? 'size-14' : undefined}>
        <Minus className={big ? 'size-6' : 'size-5'} />
      </IconButton>
      <output aria-live="polite" className={cx('tabular min-w-[4.5rem] text-center font-semibold', big ? 'text-[28px]' : 'text-[18px]')}>
        {format ? format(value) : value}
      </output>
      <IconButton label={`Increase ${label}`} tone="filled" onClick={() => set(value + step)} disabled={value >= max} className={big ? 'size-14' : undefined}>
        <Plus className={big ? 'size-6' : 'size-5'} />
      </IconButton>
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block px-1 text-[13px] font-medium text-ink2">
        {label}
      </label>
      {children}
      {error ? (
        <p className="px-1 text-[13px] text-red" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="px-1 text-[13px] text-ink3">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({ className, suffix, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { suffix?: ReactNode; invalid?: boolean }) {
  return (
    <div
      className={cx(
        'flex h-12 items-center rounded-[13px] bg-card2 px-3.5 focus-within:outline-2 focus-within:outline-blue',
        invalid && 'outline-2 outline-red',
        className,
      )}
    >
      <input {...rest} aria-invalid={invalid || undefined} className="tabular h-full w-full min-w-0 bg-transparent outline-none placeholder:text-ink3" />
      {suffix && <span className="ml-2 shrink-0 text-[15px] text-ink2">{suffix}</span>}
    </div>
  );
}

/* ---------------- Progress ---------------- */
export function ProgressBar({ value, tone = 'accent', className, label, track = 'bg-card2' }: { value: number; tone?: Tone; className?: string; label?: string; track?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cx('h-2 overflow-hidden rounded-full', track, className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
    >
      <div className="h-full rounded-full transition-[width] duration-700 ease-[var(--ease-spring)]" style={{ width: `${v * 100}%`, background: TONE_VAR[tone] }} />
    </div>
  );
}

export function Ring({
  value,
  size = 64,
  stroke = 8,
  tone = 'accent',
  children,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: Tone;
  children?: ReactNode;
  label?: string;
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(v * 100)}%`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TONE_VAR[tone]} strokeOpacity={0.18} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={TONE_VAR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.32,0.72,0,1)' }}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

/* ---------------- States ---------------- */
export function EmptyState({ icon, title, text, action, className }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center px-6 py-10 text-center', className)}>
      {icon && <div className="mb-3 grid size-14 place-items-center rounded-full bg-card2 text-ink2">{icon}</div>}
      <p className="text-[17px] font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-[15px] text-ink2">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-soft-pulse rounded-[22px] bg-card', className)} aria-hidden />;
}

export function PageLoading() {
  return (
    <div className="space-y-3 pt-16" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-48 rounded-xl" />
      <Skeleton className="h-40" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-52" />
    </div>
  );
}

/* ---------------- Rows ---------------- */
export function ListRow({
  icon,
  title,
  subtitle,
  right,
  onClick,
  to,
  chevron = true,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  to?: string;
  chevron?: boolean;
  className?: string;
}) {
  const inner = (
    <>
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[16px]">{title}</span>
        {subtitle && <span className="block truncate text-[13px] text-ink2">{subtitle}</span>}
      </span>
      {right && <span className="shrink-0 text-[15px] text-ink2">{right}</span>}
      {(onClick || to) && chevron && <ChevronRight className="size-4 shrink-0 text-ink3" aria-hidden />}
    </>
  );
  const cls = cx('press flex min-h-14 w-full items-center gap-3 rounded-[14px] px-3 py-2', (onClick || to) && 'hover-tint', className);
  if (to)
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

export function Stat({ label, value, unit, sub, tone }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; tone?: Tone }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[13px] font-medium text-ink2">{label}</p>
      <p className={cx('tabular truncate text-[24px] font-semibold leading-tight tracking-tight', tone && TONE_TEXT[tone])}>
        {value}
        {unit && <span className="ml-1 text-[15px] font-medium text-ink2">{unit}</span>}
      </p>
      {sub && <p className="truncate text-[13px] text-ink2">{sub}</p>}
    </div>
  );
}

/* ---------------- Sheet / dialog ---------------- */
let openSheets = 0;

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    openSheets++;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
      }
      if (e.key === 'Tab' && panel.current) {
        const items = panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => {
      const target = panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current;
      target?.focus({ preventScroll: true });
    }, 30);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      openSheets = Math.max(0, openSheets - 1);
      if (!openSheets) document.body.style.overflow = '';
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="presentation">
      <div className="animate-fade absolute inset-0 bg-black/50" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          'animate-sheet md:animate-pop relative flex max-h-[92dvh] w-full flex-col rounded-t-[26px] bg-card outline-none md:max-h-[86dvh] md:rounded-[26px]',
          wide ? 'md:max-w-2xl' : 'md:max-w-lg',
        )}
        style={{ boxShadow: 'var(--shadow)' }}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-card3 md:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 md:pt-5">
          <h2 id={titleId} className="min-w-0 truncate text-[19px] font-semibold">
            {title}
          </h2>
          <IconButton label="Close" tone="filled" onClick={onClose} className="size-9">
            <X className="size-[18px]" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="pb-safe border-t border-line px-5 pt-3 [padding-bottom:max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  danger,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} block onClick={onConfirm} loading={busy} data-autofocus>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="text-[15px] text-ink2">{message}</div>
    </Sheet>
  );
}
