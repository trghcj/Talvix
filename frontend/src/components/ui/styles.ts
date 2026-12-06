// Shared class names and colours (kept out of kit.tsx so that file only exports components).

export const TONES = {
  blue: 'bg-blue-500/12 text-blue-500',
  violet: 'bg-violet-500/12 text-violet-500',
  amber: 'bg-amber-500/12 text-amber-500',
  emerald: 'bg-emerald-500/12 text-emerald-500',
  teal: 'bg-teal-500/12 text-teal-500',
  rose: 'bg-rose-500/12 text-rose-500',
  slate: 'bg-(--bg-secondary) text-(--text-secondary)',
} as const;
export type Tone = keyof typeof TONES;

/** Colour for each application stage, used on every page that shows one. */
export const STAGE_TONES: Record<string, Tone> = {
  Applied: 'blue',
  Screening: 'violet',
  Shortlisted: 'amber',
  'Technical Interview': 'amber',
  'HR Interview': 'teal',
  'Offer Extended': 'emerald',
  Hired: 'emerald',
  Rejected: 'rose',
  Withdrawn: 'slate',
};

export const buttonStyles = {
  primary: 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-(--btn-primary) hover:bg-(--btn-primary-hover) text-(--btn-primary-text)! font-semibold shadow-[0_10px_24px_-12px_rgba(40,10,20,0.55)] transition disabled:opacity-50 disabled:cursor-not-allowed',
  secondary: 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-(--border-glass) bg-(--bg-surface) text-(--text-primary)! font-semibold shadow-(--shadow-sm) hover:border-(--border-color-light) transition disabled:opacity-50 disabled:cursor-not-allowed',
  ghost: 'inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full text-(--text-secondary)! font-medium hover:text-(--text-primary)! hover:bg-(--bg-secondary) transition',
  danger: 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white! font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed',
};

export const fieldStyles = {
  label: 'block text-sm font-medium text-(--text-secondary) mb-1.5',
  input: 'glass-input w-full px-3.5 py-2.5 text-sm',
  hint: 'text-xs text-(--text-muted) mt-1.5',
};

/** Shared Recharts tooltip styling that follows the theme. */
export const chartTooltip = {
  contentStyle: {
    backgroundColor: 'var(--bg-solid)',
    border: '1px solid var(--border-color)',
    borderRadius: 14,
    color: 'var(--text-primary)',
    boxShadow: 'var(--shadow-md)',
    fontSize: 13,
  },
  itemStyle: { color: 'var(--text-primary)' },
  labelStyle: { color: 'var(--text-secondary)', marginBottom: 4 },
};

export const CHART_COLORS = ['#A3264A', '#D9577A', '#E8A08F', '#6E1230', '#F2B8C6', '#5B4148', '#C98F5A', '#8B5E6B', '#E5C3B5'];

// Hex values matching the tone of each stage badge, so charts and badges agree.
const STAGE_COLORS: Record<string, string> = {
  blue: '#3b82f6', violet: '#8b5cf6', amber: '#f59e0b', teal: '#14b8a6',
  emerald: '#10b981', rose: '#f43f5e', slate: '#94a3b8',
};
export const stageColor = (stage: string) => STAGE_COLORS[STAGE_TONES[stage] ?? 'slate'];

