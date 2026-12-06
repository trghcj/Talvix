import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Logo } from '../ui/kit';

const HIGHLIGHTS = [
  'Post jobs and publish a branded careers page',
  'Track every applicant on a drag-and-drop board',
  'Resumes parsed into profiles automatically',
  'Interviews, scorecards and offer letters in one place',
];

/** Two-column sign-in / sign-up layout: brand panel on large screens, form on the right. */
export function AuthShell({ title, subtitle, children, footer }: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-2 bg-app">
      <aside className="hero-card hidden lg:flex flex-col justify-between p-12 m-4 mr-0 rounded-[2rem]!">
        <div className="absolute -top-32 -right-32 w-[28rem] h-[28rem] rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-40 -left-24 w-[26rem] h-[26rem] rounded-full bg-rose-200/20 blur-3xl" />

        <Link to="/login" className="relative inline-flex items-center gap-2 text-white!">
          <span className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-lg">
            <svg width="26" height="26" viewBox="0 0 100 100" aria-hidden="true">
              <polygon points="12,14 90,14 76,28 12,28" fill="#6E1230" />
              <polygon points="38,28 52,28 52,50 38,64" fill="#9C2346" />
              <polygon points="52,54 52,78 38,92 38,68" fill="#E07A93" />
            </svg>
          </span>
          <span className="text-2xl font-bold tracking-tight">talvix</span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">Hire with clarity, from first application to signed offer.</h2>
          <ul className="mt-8 space-y-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-white/90">
                <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-rose-200" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-white/70">For hiring teams and the candidates they're looking for.</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md animate-fade-in rounded-[2rem] bg-(--bg-card) border border-(--border-glass) shadow-(--shadow-md) p-6 sm:p-10">
          <div className="lg:hidden mb-8 flex justify-center"><Logo size={34} /></div>
          <h1 className="text-2xl sm:text-3xl font-bold text-(--text-primary) tracking-tight">{title}</h1>
          <p className="text-(--text-secondary) mt-2 mb-8">{subtitle}</p>
          {children}
          <p className="mt-8 text-center text-sm text-(--text-secondary)">{footer}</p>
        </div>
      </main>
    </div>
  );
}

export function AuthDivider() {
  return (
    <div className="flex items-center gap-3 my-6 text-xs font-medium uppercase tracking-wider text-(--text-muted)">
      <span className="flex-1 h-px bg-(--border-color)" />
      or
      <span className="flex-1 h-px bg-(--border-color)" />
    </div>
  );
}

export function GoogleButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded-xl border border-(--border-color) bg-(--bg-surface) text-(--text-primary) font-semibold hover:bg-(--bg-secondary) transition"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
        <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
      </svg>
      {label}
    </button>
  );
}

export function AuthError({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div role="alert" className="mb-5 flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm bg-rose-500/10 text-rose-500 border border-rose-500/25">
      <span>{message}</span>
      <button onClick={onClose} className="font-bold leading-none" aria-label="Dismiss">×</button>
    </div>
  );
}
