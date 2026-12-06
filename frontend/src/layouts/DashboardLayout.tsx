import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Menu, Sun, Moon, Monitor, ChevronDown, UserRound, LogOut, Briefcase, Search } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useThemeStore, type Theme } from '../store/themeStore';
import { useApiData } from '../hooks/useApiData';
import { Sidebar } from '../components/ui/Sidebar';
import { Avatar, PageLoader } from '../components/ui/kit';
import type { Candidate } from '../types/api';

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

const readCollapsed = () => {
  try { return localStorage.getItem('sidebar-collapsed') === '1'; } catch { return false; }
};

/** Closes a popover when clicking outside it. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);
  return ref;
}

export const DashboardLayout = () => {
  const { user, dbUser, loading, activeRole, activeOrganization, logout } = useAuthStore();
  const { theme, setTheme } = useThemeStore();
  const location = useLocation();
  const { data: profile } = useApiData<Candidate>(user ? '/api/candidate/profile' : null);

  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const themeRef = useDismiss(themeOpen, () => setThemeOpen(false));
  const menuRef = useDismiss(menuOpen, () => setMenuOpen(false));

  // Close the mobile drawer and menus whenever the page changes.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setMobileOpen(false);
    setMenuOpen(false);
  }

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try { localStorage.setItem('sidebar-collapsed', c ? '0' : '1'); } catch { /* not persisted */ }
      return !c;
    });
  };

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;

  const displayName = dbUser?.name || user.displayName || user.email?.split('@')[0] || 'User';
  const ThemeIcon = THEMES.find((t) => t.value === theme)?.icon ?? Moon;
  const context = activeRole === 'recruiter' ? activeOrganization?.name ?? 'Employer' : 'Candidate';

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-app">
      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 lg:h-[4.5rem] shrink-0 flex items-center gap-3 px-4 sm:px-6 lg:px-8 z-30">
          <button onClick={() => setMobileOpen(true)} className="lg:hidden p-2 -ml-2 rounded-lg text-(--text-secondary) hover:bg-(--bg-secondary)" aria-label="Open menu">
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-(--bg-surface) border border-(--border-glass) shadow-(--shadow-sm) text-(--text-secondary) truncate max-w-56">
              {activeRole === 'recruiter' ? <Briefcase className="w-3.5 h-3.5" /> : <Search className="w-3.5 h-3.5" />}
              {context}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="relative" ref={themeRef}>
              <button
                onClick={() => setThemeOpen((o) => !o)}
                className="p-2.5 rounded-full bg-(--bg-surface) border border-(--border-glass) shadow-(--shadow-sm) text-(--text-secondary) hover:text-(--text-primary) transition"
                aria-label="Change theme"
                aria-expanded={themeOpen}
              >
                <ThemeIcon className="w-5 h-5" />
              </button>
              {themeOpen && (
                <div className="absolute right-0 mt-2 w-40 p-1.5 rounded-2xl bg-(--bg-solid) border border-(--border-color) shadow-(--shadow-md) animate-fade-in">
                  {THEMES.map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      onClick={() => { setTheme(value); setThemeOpen(false); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${theme === value ? 'bg-(--accent-primary)/12 text-(--accent-primary)' : 'text-(--text-secondary) hover:bg-(--bg-secondary) hover:text-(--text-primary)'}`}
                    >
                      <Icon className="w-4 h-4" /> {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-(--bg-surface) border border-(--border-glass) shadow-(--shadow-sm) transition hover:border-(--border-color-light)"
                aria-label="Account menu"
                aria-expanded={menuOpen}
              >
                <Avatar name={displayName} src={profile?.profile_picture_url} size={34} />
                <span className="hidden md:block text-sm font-medium text-(--text-primary) max-w-36 truncate">{displayName}</span>
                <ChevronDown className="hidden md:block w-4 h-4 text-(--text-muted)" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-(--bg-solid) border border-(--border-color) shadow-(--shadow-md) overflow-hidden animate-fade-in">
                  <div className="p-4 flex items-center gap-3 border-b border-(--border-color)">
                    <Avatar name={displayName} src={profile?.profile_picture_url} size={44} />
                    <div className="min-w-0">
                      <p className="font-semibold text-(--text-primary) truncate">{displayName}</p>
                      <p className="text-xs text-(--text-secondary) truncate">{user.email}</p>
                    </div>
                  </div>
                  <div className="p-1.5">
                    <Link to="/dashboard/profile" className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-(--text-secondary)! hover:bg-(--bg-secondary) hover:text-(--text-primary)!">
                      <UserRound className="w-4 h-4" /> My profile
                    </Link>
                    <button onClick={() => logout()} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-rose-500 hover:bg-rose-500/10">
                      <LogOut className="w-4 h-4" /> Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto custom-scrollbar">
          <div className="px-4 sm:px-6 lg:px-8 pt-2 pb-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
