import type { ComponentType } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Briefcase, PlusCircle, Users, Globe, Search, ClipboardList, UserRound,
  BarChart3, UsersRound, Settings, Server, Building2, Repeat, LogOut, PanelLeftClose, PanelLeftOpen, X,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { Logo } from './kit';

type NavItem = { to: string; label: string; icon: ComponentType<{ className?: string }>; end?: boolean };

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

function NavSection({ title, items, collapsed, onNavigate }: {
  title?: string;
  items: NavItem[];
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-1">
      {title && !collapsed && (
        <p className="px-3 pt-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-(--text-muted)">{title}</p>
      )}
      {title && collapsed && <div className="mx-3 my-4 border-t border-(--border-color)" />}
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          title={collapsed ? label : undefined}
          onClick={onNavigate}
          className={({ isActive }) => cx(
            'group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-all',
            collapsed && 'justify-center',
            isActive
              ? 'bg-(--nav-active) text-(--text-primary)! font-semibold shadow-(--shadow-sm) [&>svg]:text-(--accent-primary)'
              : 'text-(--text-secondary)! hover:bg-(--bg-secondary) hover:text-(--text-primary)!',
          )}
        >
          <Icon className="w-[18px] h-[18px] shrink-0" />
          {!collapsed && <span className="truncate">{label}</span>}
        </NavLink>
      ))}
    </div>
  );
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const { logout, activeRole, setActiveRole, isOrgAdmin, isSuperAdmin, activeOrganization, organizations, setActiveOrganization } = useAuthStore();
  const isRecruiter = activeRole === 'recruiter';

  const main: NavItem[] = [{ to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true }];
  if (isRecruiter && activeOrganization) {
    main.push(
      { to: '/dashboard/jobs', label: 'Jobs', icon: Briefcase, end: true },
      { to: '/dashboard/jobs/create', label: 'Post a job', icon: PlusCircle },
      { to: '/dashboard/applicants', label: 'Applicants', icon: Users },
      { to: '/dashboard/career-page', label: 'Careers page', icon: Globe },
    );
  }
  if (!isRecruiter) {
    main.push(
      { to: '/dashboard/candidate/jobs', label: 'Find jobs', icon: Search, end: true },
      { to: '/dashboard/candidate/applications', label: 'My applications', icon: ClipboardList },
    );
  }
  main.push({ to: '/dashboard/profile', label: 'Profile', icon: UserRound });

  const admin: NavItem[] = [
    { to: '/dashboard/admin', label: 'Analytics', icon: BarChart3, end: true },
    { to: '/dashboard/admin/users', label: 'Team', icon: UsersRound },
    { to: '/dashboard/admin/settings', label: 'Settings', icon: Settings },
  ];
  const platform: NavItem[] = [
    { to: '/dashboard/superadmin', label: 'Platform', icon: Server, end: true },
    { to: '/dashboard/superadmin/organizations', label: 'Organizations', icon: Building2 },
  ];

  // On mobile the drawer is always shown expanded.
  const isCollapsed = collapsed && !mobileOpen;
  const footerButton = cx(
    'w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
    isCollapsed && 'justify-center',
  );

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden" onClick={onCloseMobile} />}

      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex flex-col bg-(--bg-surface) border-r border-(--border-glass) transition-all duration-300',
          'lg:static lg:translate-x-0 lg:m-3 lg:mr-0 lg:rounded-[1.75rem] lg:border lg:shadow-(--shadow-md)',
          mobileOpen ? 'translate-x-0 w-72' : '-translate-x-full w-72',
          isCollapsed ? 'lg:w-20' : 'lg:w-64',
        )}
      >
        <div className={cx('h-16 flex items-center shrink-0 px-4', isCollapsed ? 'justify-center' : 'justify-between')}>
          {!isCollapsed && <Logo size={28} />}
          <button
            onClick={mobileOpen ? onCloseMobile : onToggleCollapsed}
            className="p-2 rounded-lg text-(--text-muted) hover:text-(--text-primary) hover:bg-(--bg-secondary) transition"
            aria-label={mobileOpen ? 'Close menu' : isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : isCollapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
          </button>
        </div>

        {isRecruiter && !isCollapsed && organizations.length > 1 && (
          <div className="px-4 pb-3">
            <label className="sr-only" htmlFor="org-switcher">Organization</label>
            <select
              id="org-switcher"
              value={activeOrganization?.id ?? ''}
              onChange={(e) => {
                const org = organizations.find((m) => m.organization.id === Number(e.target.value))?.organization;
                if (org) setActiveOrganization(org);
              }}
              className="glass-input w-full px-3 py-2 text-sm font-medium cursor-pointer"
            >
              {organizations.map((m) => <option key={m.organization.id} value={m.organization.id}>{m.organization.name}</option>)}
            </select>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto custom-scrollbar px-3 pb-4">
          <NavSection items={main} collapsed={isCollapsed} onNavigate={onCloseMobile} />
          {isRecruiter && activeOrganization && isOrgAdmin && (
            <NavSection title="Admin" items={admin} collapsed={isCollapsed} onNavigate={onCloseMobile} />
          )}
          {isSuperAdmin && <NavSection title="Super admin" items={platform} collapsed={isCollapsed} onNavigate={onCloseMobile} />}
        </nav>

        <div className="p-3 border-t border-(--border-color) space-y-1 lg:rounded-b-[1.75rem]">
          <button
            onClick={() => { setActiveRole(isRecruiter ? 'candidate' : 'recruiter'); onCloseMobile(); }}
            title={isCollapsed ? `Switch to ${isRecruiter ? 'candidate' : 'employer'}` : undefined}
            className={cx(footerButton, 'text-(--text-secondary) hover:bg-(--bg-secondary) hover:text-(--text-primary)')}
          >
            <Repeat className="w-[18px] h-[18px] shrink-0" />
            {!isCollapsed && <span>Switch to {isRecruiter ? 'candidate' : 'employer'}</span>}
          </button>
          <button
            onClick={() => logout()}
            title={isCollapsed ? 'Log out' : undefined}
            className={cx(footerButton, 'text-rose-500 hover:bg-rose-500/10')}
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" />
            {!isCollapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
