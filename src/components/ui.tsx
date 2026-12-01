import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Loader2, Minus, Plus, X } from 'lucide-react';
import { useMediaQuery } from '../hooks/app';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export type Tone = 'accent' | 'blue' | 'orange' | 'red' | 'purple' | 'teal' | 'yellow' | 'pink' | 'gray' | 'ink';

export const TONE_TEXT: Record<Tone, string> = {
  accent: 'text-accent',
  blue: 'text-blue',
  orange: 'text-orange',
  red: 'text-red',
  purple: 'text-purple',
  teal: 'text-teal',
  yellow: 'text-yellow',
  pink: 'text-pink',
  gray: 'text-ink2',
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
  pink: 'bg-pink-soft',
  gray: 'bg-card2',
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
  pink: 'var(--pink)',
  gray: '#8e8e93',
  ink: 'var(--ink)',
};

/* ---------------- Button ---------------- */
type Variant = 'primary' | 'secondary' | 'tinted' | 'ghost' | 'danger' | 'plain';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent font-semibold',
  secondary: 'bg-card2 text-ink font-semibold',
  tinted: 'bg-accent-soft text-accent font-semibold',
  ghost: 'text-accent font-medium',
  danger: 'bg-red-soft text-red font-semibold',
  plain: 'text-ink font-medium',
};
const SIZE = {
  sm: 'h-8 px-3.5 text-[15px] rounded-full gap-1.5',
  md: 'h-11 px-4 text-[17px] rounded-[12px] gap-2',
  lg: 'h-[50px] px-5 text-[17px] rounded-[14px] gap-2',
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
        'press inline-flex select-none items-center justify-center whitespace-nowrap disabled:opacity-35',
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
        'press inline-flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-35',
        tone === 'plain' && 'text-accent',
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
    <As className={cx('rounded-[18px] bg-card p-4', className)} {...rest}>
      {children}
    </As>
  );
}

/** Title inside a card (Apple Health style: coloured headline, optional action on the right). */
export function SectionTitle({ children, action, className, tone }: { children: ReactNode; action?: ReactNode; className?: string; tone?: Tone }) {
  return (
    <div className={cx('mb-2.5 flex min-h-7 items-center justify-between gap-3 px-1', className)}>
      <h2 className={cx('t-headline', tone ? TONE_TEXT[tone] : 'text-ink')}>{children}</h2>
      {action}
    </div>
  );
}

/** Bold section heading between cards (Apple Fitness "Trends", "Sessions"…). */
export function SectionHeader({ children, to, linkLabel = 'Show More', className }: { children: ReactNode; to?: string; linkLabel?: string; className?: string }) {
  return (
    <div className={cx('mb-2 mt-7 flex items-baseline justify-between gap-3 px-1 first:mt-0', className)}>
      <h2 className="t-title2">{children}</h2>
      {to && (
        <Link to={to} className="press t-callout shrink-0 text-accent">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}

/**
 * iOS navigation: a large title in the page, and a compact bar that stays
 * on top and gains its blurred material once the large title scrolls under it.
 */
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
  const sentinel = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting && e.boundingClientRect.top < 100), {
      rootMargin: '-60px 0px 0px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const goBack = () => {
    if (!back) return;
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate(back.to);
  };

  return (
    <>
      <div
        className={cx(
          'pt-safe sticky top-0 z-30 -mx-4 transition-[background-color,box-shadow,backdrop-filter] duration-300 sm:-mx-6 lg:-mx-10',
          collapsed ? 'material shadow-[inset_0_-0.5px_0_var(--sep)]' : 'bg-transparent',
        )}
      >
        <div className="relative flex h-11 items-center justify-between gap-2 px-2 sm:px-4 lg:px-8">
          <div className="z-10 flex min-w-0 flex-1 items-center">
            {back && (
              <button type="button" onClick={goBack} className="press -ml-0.5 flex h-11 items-center gap-0.5 rounded-xl pr-2 text-[17px] text-accent">
                <ChevronLeft className="size-[26px] -mr-0.5" strokeWidth={2.4} aria-hidden />
                <span className="truncate">{back.label}</span>
              </button>
            )}
          </div>
          <p
            aria-hidden
            className={cx(
              't-headline pointer-events-none absolute inset-x-28 truncate text-center transition-opacity duration-200',
              collapsed ? 'opacity-100' : 'opacity-0',
            )}
          >
            {title}
          </p>
          <div className="z-10 flex flex-1 items-center justify-end gap-0.5">{actions}</div>
        </div>
      </div>
      <header className="mb-4 px-1 pt-1 sm:mb-5">
        {subtitle && <p className="t-foot font-semibold uppercase text-ink2">{subtitle}</p>}
        <h1 className="t-large line-clamp-2 [overflow-wrap:anywhere]">{title}</h1>
        <div ref={sentinel} className="h-px" aria-hidden />
      </header>
    </>
  );
}

/* ---------------- Inputs ---------------- */

/** iOS segmented control with a sliding thumb. */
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
  const ref = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const [ready, setReady] = useState(false);
  const idx = options.findIndex((o) => o.value === value);

  useLayoutEffect(() => {
    const measure = () => {
      const btn = ref.current?.querySelectorAll<HTMLElement>('[role=radio]')[idx];
      if (btn) setThumb({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    measure();
    if (typeof ResizeObserver === 'undefined' || !ref.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [idx, options.length]);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 60);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div ref={ref} role="radiogroup" aria-label={label} className={cx('relative flex rounded-[9px] bg-card2 p-[2px]', className)}>
      {thumb && idx >= 0 && (
        <span
          aria-hidden
          className={cx(
            'absolute bottom-[2px] top-[2px] rounded-[7px] bg-[#636366] shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)] light:bg-white',
            ready && 'transition-[left,width] duration-[380ms] ease-[var(--ease-spring)]',
          )}
          style={{ left: thumb.left, width: thumb.width }}
        />
      )}
      {options.map((o, i) => {
        const on = i === idx;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative z-10 flex-1 truncate rounded-[7px] px-2 transition-[color,font-weight] duration-200',
              size === 'sm' ? 'h-7 text-[13px]' : 'h-8 text-[14px]',
              on ? 'font-semibold text-ink' : 'font-medium text-ink',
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
        'press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium transition-colors duration-200',
        selected ? cx(TONE_SOFT[tone], TONE_TEXT[tone], 'font-semibold') : 'bg-card2 text-ink',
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

/** The bare iOS switch. */
export function Switch({ checked, onChange, id, label }: { checked: boolean; onChange: (v: boolean) => void; id?: string; label?: string }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-label={label}
        className="peer absolute inset-0 z-10 cursor-pointer opacity-0"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="h-[31px] w-[51px] rounded-full bg-card3 transition-colors duration-300 peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue" />
      <span className="pointer-events-none absolute left-[2px] top-[2px] size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15),0_3px_1px_rgba(0,0,0,0.06)] transition-transform duration-[400ms] ease-[var(--ease-spring)] peer-checked:translate-x-5" />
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
        <span className="t-body block">{label}</span>
        {description && <span className="t-foot block text-ink2">{description}</span>}
      </span>
      <Switch id={id} checked={checked} onChange={onChange} />
    </label>
  );
}

/** Press-and-hold repeats, like UIStepper. */
function useRepeat(fn: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const stop = () => {
    window.clearTimeout(timer.current);
    window.clearInterval(timer.current);
  };
  useEffect(() => stop, []);
  return {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      stop();
      timer.current = window.setTimeout(() => {
        timer.current = window.setInterval(() => fnRef.current(), 90);
      }, 420);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  };
}

/** iOS stepper: value, then a joined − | + control. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  format,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => ReactNode;
  label: string;
}) {
  const valRef = useRef(value);
  valRef.current = value;
  const set = (v: number) => {
    const next = Math.min(max, Math.max(min, Math.round(v * 100) / 100));
    valRef.current = next;
    onChange(next);
  };
  const dec = useRepeat(() => set(valRef.current - step));
  const inc = useRepeat(() => set(valRef.current + step));
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <output aria-live="polite" className="tabular min-w-[2.5rem] text-right text-[17px] text-ink2">
        {format ? format(value) : value}
      </output>
      <div className="inline-flex h-8 items-center rounded-[9px] bg-card2">
        <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - step)} {...dec} className="press grid h-8 w-[46px] place-items-center rounded-l-[9px] text-ink disabled:opacity-30">
          <Minus className="size-[18px]" strokeWidth={2.4} />
        </button>
        <span className="h-[18px] w-px bg-sep" aria-hidden />
        <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(value + step)} {...inc} className="press grid h-8 w-[46px] place-items-center rounded-r-[9px] text-ink disabled:opacity-30">
          <Plus className="size-[18px]" strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="t-foot block px-1 font-medium text-ink2">
        {label}
      </label>
      {children}
      {error ? (
        <p className="t-foot px-1 text-red" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="t-foot px-1 text-ink3">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({ className, suffix, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { suffix?: ReactNode; invalid?: boolean }) {
  return (
    <div
      className={cx(
        'flex h-11 items-center rounded-[10px] bg-card2 px-3 focus-within:outline-2 focus-within:outline-blue',
        invalid && 'outline-2 outline-red',
        className,
      )}
    >
      <input {...rest} aria-invalid={invalid || undefined} className="h-full w-full min-w-0 bg-transparent text-[17px] outline-none placeholder:text-ink3" />
      {suffix && <span className="ml-2 shrink-0 text-[17px] text-ink2">{suffix}</span>}
    </div>
  );
}

/* ---------------- Grouped lists (iOS Settings style) ---------------- */

export function Group({ header, footer, children, className }: { header?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('mb-8', className)}>
      {header && <h3 className="t-foot mb-1.5 px-4 uppercase text-ink2">{header}</h3>}
      <div className="overflow-hidden rounded-[12px] bg-card">{children}</div>
      {footer && <div className="t-foot mt-1.5 px-4 text-ink2">{footer}</div>}
    </section>
  );
}

export function IconTile({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="grid size-[29px] shrink-0 place-items-center rounded-[7px] text-white [&>svg]:size-[18px]" style={{ background: TONE_VAR[tone] }} aria-hidden>
      {children}
    </span>
  );
}

export interface RowProps {
  icon?: ReactNode;
  tone?: Tone;
  label: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  to?: string;
  chevron?: boolean;
  checked?: boolean;
  destructive?: boolean;
  action?: boolean;
  htmlFor?: string;
  disabled?: boolean;
}

/** One row of a grouped list: [icon tile] label · value [control] [✓] [›]. */
export function Row({ icon, tone = 'gray', label, sub, value, right, onClick, to, chevron, checked, destructive, action, htmlFor, disabled }: RowProps) {
  const clickable = !!(onClick || to || htmlFor);
  const showChevron = chevron ?? !!(to || (onClick && !action && !destructive && checked === undefined));
  const inner = (
    <>
      {icon && <IconTile tone={tone}>{icon}</IconTile>}
      <span
        className={cx(
          'relative flex min-h-11 min-w-0 flex-1 items-center gap-3 self-stretch py-2.5 pr-4',
          'after:absolute after:bottom-0 after:left-0 after:right-0 after:h-px after:scale-y-50 after:bg-sep after:content-[""] group-last/row:after:hidden',
        )}
      >
        <span className="min-w-0 flex-1 text-left">
          <span className={cx('t-body block', destructive ? 'text-red' : action ? 'text-accent' : 'text-ink')}>{label}</span>
          {sub && <span className="t-foot mt-0.5 block text-ink2">{sub}</span>}
        </span>
        {value != null && <span className="t-body shrink-0 text-right text-ink2">{value}</span>}
        {right}
        {checked !== undefined && <Check className={cx('size-5 shrink-0 text-accent transition-opacity', checked ? 'opacity-100' : 'opacity-0')} strokeWidth={2.6} aria-hidden />}
        {showChevron && <ChevronRight className="-mr-1 size-[18px] shrink-0 text-ink3" strokeWidth={2.6} aria-hidden />}
      </span>
    </>
  );
  const cls = cx(
    'group/row flex w-full items-center gap-3.5 pl-4 text-left transition-colors duration-150',
    clickable && !disabled && 'cursor-pointer active:bg-card3 [@media(hover:hover)]:hover:bg-card2/60',
    disabled && 'opacity-40',
  );
  if (to)
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    );
  if (htmlFor)
    return (
      <label htmlFor={htmlFor} className={cls}>
        {inner}
      </label>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} disabled={disabled} className={cls} role={checked !== undefined ? 'menuitemradio' : undefined} aria-checked={checked}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

export function ToggleRow({ checked, onChange, ...rest }: Omit<RowProps, 'right' | 'htmlFor' | 'onClick'> & { checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return <Row {...rest} htmlFor={id} chevron={false} right={<Switch id={id} checked={checked} onChange={onChange} />} />;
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
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TONE_VAR[tone]} strokeOpacity={0.2} strokeWidth={stroke} />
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
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.32,0.72,0,1)' }}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

/** Concentric activity rings (outer → inner). Values above 1 keep going round, like Apple's rings. */
export function Rings({ rings, size = 132, label }: { rings: { value: number; tone: Tone }[]; size?: number; label: string }) {
  const stroke = Math.round(size * 0.115);
  const gap = Math.max(2, Math.round(size * 0.02));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" role="img" aria-label={label}>
      {rings.map((ring, i) => {
        const r = size / 2 - stroke / 2 - i * (stroke + gap);
        if (r <= stroke / 2) return null;
        const c = 2 * Math.PI * r;
        const v = Math.max(0, Number.isFinite(ring.value) ? ring.value : 0);
        const shown = Math.min(v, 1.999);
        return (
          <g key={i}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TONE_VAR[ring.tone]} strokeOpacity={0.22} strokeWidth={stroke} />
            {v > 0.001 && (
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={TONE_VAR[ring.tone]}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - Math.min(shown, 1))}
                style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(0.32,0.72,0,1)' }}
              />
            )}
            {shown > 1 && (
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={TONE_VAR[ring.tone]}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - (shown - 1))}
                style={{ filter: 'drop-shadow(0 0 2px rgba(0,0,0,0.5))', transition: 'stroke-dashoffset 1.1s cubic-bezier(0.32,0.72,0,1)' }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ---------------- States ---------------- */
export function EmptyState({ icon, title, text, action, className }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center px-6 py-10 text-center', className)}>
      {icon && <div className="mb-3 grid size-14 place-items-center rounded-full bg-card2 text-ink2">{icon}</div>}
      <p className="t-title3">{title}</p>
      {text && <p className="t-sub mt-1 max-w-sm text-ink2">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-soft-pulse rounded-[18px] bg-card', className)} aria-hidden />;
}

export function PageLoading() {
  return (
    <div className="space-y-3 pt-16" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-10 w-48 rounded-xl" />
      <Skeleton className="h-40" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-52" />
    </div>
  );
}

/* ---------------- Rows (legacy simple row) ---------------- */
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
        <span className="t-body block truncate">{title}</span>
        {subtitle && <span className="t-foot block truncate text-ink2">{subtitle}</span>}
      </span>
      {right && <span className="shrink-0 text-[15px] text-ink2">{right}</span>}
      {(onClick || to) && chevron && <ChevronRight className="size-4 shrink-0 text-ink3" aria-hidden />}
    </>
  );
  const cls = cx('press flex min-h-14 w-full items-center gap-3 rounded-[12px] px-3 py-2', (onClick || to) && 'hover-tint', className);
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
      <p className="t-foot truncate font-medium text-ink2">{label}</p>
      <p className={cx('tabular truncate text-[26px] font-semibold leading-tight', tone && TONE_TEXT[tone])}>
        {value}
        {unit && <span className="ml-1 text-[15px] font-medium text-ink2">{unit}</span>}
      </p>
      {sub && <p className="t-foot truncate text-ink2">{sub}</p>}
    </div>
  );
}

/* ---------------- Sheet / dialog ---------------- */
let openSheets = 0;

/**
 * Bottom sheet on phones (swipe down to close), centred dialog on larger screens.
 * Animates in and out; traps focus; Esc closes.
 */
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
  const desktop = useMediaQuery('(min-width: 768px)');
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<{ y: number; t: number } | null>(null);

  // keep the sheet on screen while its exit animation plays
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      setDrag(0);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
      setDrag(0);
    }, 270);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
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
    }, 40);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      openSheets = Math.max(0, openSheets - 1);
      if (!openSheets) document.body.style.overflow = '';
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [mounted]);

  if (!mounted) return null;

  const onDown = (e: ReactPointerEvent) => {
    if (desktop || closing || (e.target as HTMLElement).closest('button')) return;
    dragStart.current = { y: e.clientY, t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    if (!dragStart.current) return;
    const dy = e.clientY - dragStart.current.y;
    setDrag(dy > 0 ? dy : dy / 6); // a little resistance upwards
  };
  const onUp = (e: ReactPointerEvent) => {
    const s = dragStart.current;
    dragStart.current = null;
    if (!s) return;
    const dy = e.clientY - s.y;
    const v = dy / Math.max(1, performance.now() - s.t);
    if (dy > 120 || (dy > 30 && v > 0.55)) closeRef.current();
    else setDrag(0);
  };
  const dragging = dragStart.current != null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="presentation">
      <div
        className={cx('absolute inset-0 bg-black/45', closing ? 'animate-fade-out' : 'animate-fade')}
        style={drag > 0 ? { opacity: Math.max(0.2, 1 - drag / 500) } : undefined}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          'relative flex max-h-[92dvh] w-full flex-col rounded-t-[14px] bg-card outline-none md:max-h-[86dvh] md:rounded-[16px]',
          closing ? (desktop ? 'animate-pop-out' : 'animate-sheet-out') : desktop ? 'animate-pop' : 'animate-sheet',
          wide ? 'md:max-w-2xl' : 'md:max-w-lg',
        )}
        style={{
          boxShadow: 'var(--shadow)',
          transform: drag ? `translateY(${drag}px)` : undefined,
          transition: dragging ? 'none' : 'transform 0.45s cubic-bezier(0.32,0.72,0,1)',
        }}
      >
        <div className="touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="mx-auto mt-[6px] h-[5px] w-9 rounded-full bg-card3 md:hidden" aria-hidden />
          <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-2.5 md:px-5 md:pt-4">
            <h2 id={titleId} className="t-headline min-w-0 truncate">
              {title}
            </h2>
            <button type="button" onClick={onClose} aria-label="Close" className="press grid size-[30px] shrink-0 place-items-center rounded-full bg-card2 text-ink2">
              <X className="size-4" strokeWidth={2.6} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 md:px-5">{children}</div>
        {footer && <div className="border-t border-sep px-4 pt-3 [padding-bottom:max(1rem,env(safe-area-inset-bottom))] md:px-5">{footer}</div>}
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
      <div className="t-sub text-ink2">{message}</div>
    </Sheet>
  );
}
