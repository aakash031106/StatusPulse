import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Settings,
  User,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { canRolePerform } from '../../utils/formatters.js';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/monitors', label: 'Monitors', icon: Radio },
  { to: '/incidents', label: 'Incidents', icon: AlertTriangle },
  { to: '/settings/channels', label: 'Webhooks', icon: Webhook, permission: 'channel:read' },
  { to: '/settings/members', label: 'Members', icon: Users },
  { to: '/settings/workspace', label: 'Workspace', icon: Settings },
  { to: '/settings/profile', label: 'Profile', icon: User },
];

export function AppLayout() {
  const { user, workspace, logout } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    await logout();
    addToast('Signed out of StatusPulse', 'info');
    navigate('/login');
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-2.5 px-4 py-5 border-b border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <span className="text-base font-semibold tracking-tight text-white">StatusPulse</span>
            <p className="text-[11px] text-slate-400 leading-none mt-0.5">Uptime Platform</p>
          </div>
        </div>

        {workspace && (
          <div className="mx-3 mt-4 rounded-lg border border-slate-800 bg-slate-800/60 px-3 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Workspace
            </p>
            <p className="truncate text-sm font-medium text-white mt-0.5">{workspace.name}</p>
          </div>
        )}

        <nav className="mt-4 space-y-1 px-3" aria-label="Primary navigation">
          {NAV_ITEMS.filter((item) => !item.permission || canRolePerform(user?.role, item.permission)).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800 p-3 space-y-2">
        {workspace?.slug && (
          <Link
            to={`/status/${workspace.slug}`}
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <span className="flex items-center gap-2">
              <Globe
                className={`h-3.5 w-3.5 ${
                  workspace.statusPage?.enabled ? 'text-emerald-400' : 'text-slate-400'
                }`}
              />
              Public Status Page
            </span>
            <span className="flex items-center gap-1.5">
              {!workspace.statusPage?.enabled && (
                <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300">
                  Off
                </span>
              )}
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
            </span>
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 bg-slate-900 border-r border-slate-800">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-slate-900 text-white h-full">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-slate-400 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{workspace?.name || 'Workspace'}</span>
              <span>/</span>
              <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 font-medium capitalize text-slate-700">
                {user?.role}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/incidents?status=open"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              title="View open incidents"
              aria-label="View open incidents"
            >
              <Bell className="h-4 w-4" />
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm hover:bg-slate-50"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                  {user?.name?.charAt(0).toUpperCase() || 'U'}
                </span>
                <span className="hidden sm:inline max-w-[140px] truncate font-medium text-slate-700">
                  {user?.name}
                </span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-40">
                  <div className="border-b border-slate-100 px-3.5 py-2">
                    <p className="truncate text-xs font-semibold text-slate-900">{user?.name}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  </div>
                  <Link
                    to="/settings/profile"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Profile settings
                  </Link>
                  <Link
                    to="/settings/workspace"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Workspace settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="block w-full px-3.5 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
