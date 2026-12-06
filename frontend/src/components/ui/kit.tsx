// Small shared building blocks so every page has the same header, cards, badges and empty states.
import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { STAGE_TONES, TONES, type Tone } from './styles';

type Icon = ComponentType<{ className?: string }>;

const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');

export function PageHeader({ title, subtitle, icon: IconCmp, actions, back }: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: Icon;
  actions?: ReactNode;
  back?: { to: string; label: string };
}) {
  return (
    <header className="mb-8">
      {back && (
        <Link to={back.to} className="inline-flex items-center gap-1.5 text-sm font-medium text-(--text-secondary)! hover:text-(--text-primary)! mb-3">
          <ArrowLeft className="w-4 h-4" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-(--text-primary) flex items-center gap-3">
            {IconCmp && (
              <span className="w-11 h-11 rounded-2xl bg-(--bg-surface) border border-(--border-glass) shadow-(--shadow-sm) text-(--accent-primary) flex items-center justify-center shrink-0">
                <IconCmp className="w-5 h-5" />
              </span>
            )}
            <span className="truncate">{title}</span>
          </h1>
          {subtitle && <p className="text-(--text-secondary) mt-1.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
    </header>
  );
}

export function Panel({ title, action, children, className, padded = true }: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={cx('rounded-[1.75rem] bg-(--bg-card) border border-(--border-glass) shadow-(--shadow-sm)', padded && 'p-5 sm:p-6', className)}>
      {(title || action) && (
        <div className={cx('flex items-center justify-between gap-3', padded ? 'mb-4' : 'px-5 sm:px-6 pt-5 pb-4')}>
          {title && <h2 className="text-base font-semibold text-(--text-primary)">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, icon: IconCmp, tone = 'blue', hint, loading }: {
  label: string;
  value: ReactNode;
  icon?: Icon;
  tone?: Tone;
  hint?: ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="rounded-[1.75rem] bg-(--bg-card) border border-(--border-glass) shadow-(--shadow-sm) p-5 flex flex-col gap-3 transition hover:-translate-y-0.5 hover:shadow-(--shadow-md)">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-(--text-muted)">{label}</span>
        {IconCmp && (
          <span className={cx('w-10 h-10 rounded-full flex items-center justify-center ring-1 ring-(--border-glass)', TONES[tone])}>
            <IconCmp className="w-[18px] h-[18px]" />
          </span>
        )}
      </div>
      {loading ? (
        <div className="h-8 w-16 rounded-md bg-(--bg-secondary) animate-pulse" />
      ) : (
        <p className="text-[2rem] leading-none font-semibold tracking-tight text-(--text-primary) tabular-nums">{value}</p>
      )}
      {hint && <p className="text-xs text-(--text-muted) -mt-1">{hint}</p>}
    </div>
  );
}

export function Badge({ tone = 'slate', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  );
}

export function StageBadge({ stage }: { stage?: string | null }) {
  const label = stage || 'Applied';
  return <Badge tone={STAGE_TONES[label] ?? 'slate'}>{label}</Badge>;
}

export function EmptyState({ icon: IconCmp, title, description, action }: {
  icon?: Icon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      {IconCmp && (
        <span className="w-14 h-14 rounded-2xl bg-(--bg-surface) border border-(--border-glass) shadow-(--shadow-sm) text-(--accent-primary) flex items-center justify-center mb-4">
          <IconCmp className="w-7 h-7" />
        </span>
      )}
      <p className="font-semibold text-(--text-primary)">{title}</p>
      {description && <p className="text-sm text-(--text-secondary) mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Avatar({ name, src, size = 40 }: { name?: string | null; src?: string | null; size?: number }) {
  const initials = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
  return src ? (
    <img src={src} alt="" className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />
  ) : (
    <span
      className="rounded-full bg-linear-to-br from-[#7A1535] via-[#A3264A] to-[#E07A93] text-white font-semibold flex items-center justify-center shrink-0"
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }}
    >
      {initials}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('rounded-xl bg-(--bg-secondary) animate-pulse', className)} />;
}

export function Spinner({ size = 24 }: { size?: number }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className="inline-block rounded-full border-2 border-(--border-color-light) border-t-(--accent-primary) animate-spin"
      style={{ width: size, height: size }}
    />
  );
}

export function PageLoader() {
  return (
    <div className="flex items-center justify-center py-24">
      <Spinner size={32} />
    </div>
  );
}

/** Talvix mark drawn as SVG so it stays crisp and works on light and dark backgrounds. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="talvix-top" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6E1230" />
          <stop offset="100%" stopColor="#C8536F" />
        </linearGradient>
      </defs>
      <polygon points="12,14 90,14 76,28 12,28" fill="url(#talvix-top)" />
      <polygon points="38,28 52,28 52,50 38,64" fill="#9C2346" />
      <polygon points="52,54 52,78 38,92 38,68" fill="#E07A93" />
    </svg>
  );
}

export function Logo({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <span className={['inline-flex items-center gap-2 select-none', className].filter(Boolean).join(' ')}>
      <LogoMark size={size} />
      <span className="font-bold tracking-tight text-(--text-primary)" style={{ fontSize: size * 0.72 }}>talvix</span>
    </span>
  );
}
