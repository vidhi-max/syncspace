import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  FileText,
  MessageSquare,
  Paperclip,
  Bell,
  Settings,
  User,
  Sun,
  Moon,
  LogOut,
  Plus,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useWorkspaces } from '../../context/WorkspaceContext';
import { useSocket } from '../../context/SocketContext';
import { Avatar, Logo, Button } from '../ui';
import { CreateWorkspaceModal } from '../workspace/CreateWorkspaceModal';
import { cn } from '../../utils/format';

export function AppShell({ children, title, subtitle, actions }) {
  const { user, counts, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { workspaces, fetchWorkspaces, joinWorkspaceRoom } = useWorkspaces();
  const { connected } = useSocket();
  const { workspaceId } = useParams();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [wsModalOpen, setWsModalOpen] = useState(false);

  const activeWorkspaceId = workspaceId || workspaces[0]?._id;
  const activeWorkspace = workspaces.find((w) => w._id === activeWorkspaceId) || null;

  useEffect(() => {
    if (activeWorkspaceId) {
      joinWorkspaceRoom(activeWorkspaceId);
    }
  }, [activeWorkspaceId, joinWorkspaceRoom]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItemClass = ({ isActive }) =>
    cn(
      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors',
      isActive
        ? 'bg-brand-soft text-brand'
        : 'text-ink-secondary hover:bg-hover hover:text-ink'
    );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-subtle border-r border-line">
      <div className="h-14 px-4 flex items-center justify-between border-b border-line shrink-0">
        <Link to="/dashboard" onClick={() => setSidebarOpen(false)}>
          <Logo size="sm" />
        </Link>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-hover"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Global navigation */}
        <nav className="space-y-0.5" aria-label="Main navigation">
          <NavLink to="/dashboard" className={navItemClass} onClick={() => setSidebarOpen(false)}>
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/notifications" className={navItemClass} onClick={() => setSidebarOpen(false)}>
            <Bell className="w-4 h-4 shrink-0" />
            <span className="flex-1">Notifications</span>
            {counts.unreadNotifications > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-brand text-brand-ink text-[10px] font-bold leading-none">
                {counts.unreadNotifications > 99 ? '99+' : counts.unreadNotifications}
              </span>
            )}
          </NavLink>
          <NavLink to="/profile" className={navItemClass} onClick={() => setSidebarOpen(false)}>
            <User className="w-4 h-4 shrink-0" />
            <span>Profile</span>
          </NavLink>
        </nav>

        {/* Active workspace context */}
        {activeWorkspace && (
          <div>
            <div className="px-3 mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted truncate">
                {activeWorkspace.name}
              </span>
            </div>
            <nav className="space-y-0.5" aria-label="Workspace navigation">
              <NavLink
                to={`/workspaces/${activeWorkspace._id}`}
                end
                className={navItemClass}
                onClick={() => setSidebarOpen(false)}
              >
                <FolderKanban className="w-4 h-4 shrink-0" />
                <span>Overview & Projects</span>
              </NavLink>
              <NavLink
                to={`/workspaces/${activeWorkspace._id}/documents`}
                className={navItemClass}
                onClick={() => setSidebarOpen(false)}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Documents</span>
              </NavLink>
              <NavLink
                to={`/workspaces/${activeWorkspace._id}/chat`}
                className={navItemClass}
                onClick={() => setSidebarOpen(false)}
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Team Chat</span>
              </NavLink>
              <NavLink
                to={`/workspaces/${activeWorkspace._id}/resources`}
                className={navItemClass}
                onClick={() => setSidebarOpen(false)}
              >
                <Paperclip className="w-4 h-4 shrink-0" />
                <span>Shared Resources</span>
              </NavLink>
              <NavLink
                to={`/workspaces/${activeWorkspace._id}/settings`}
                className={navItemClass}
                onClick={() => setSidebarOpen(false)}
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>Workspace Settings</span>
              </NavLink>
            </nav>
          </div>
        )}

        {/* Workspace switcher */}
        <div>
          <div className="px-3 mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Workspaces
            </span>
            <button
              type="button"
              onClick={() => setWsModalOpen(true)}
              className="p-1 rounded-md text-ink-muted hover:text-brand hover:bg-hover transition-colors"
              title="Create workspace"
              aria-label="Create workspace"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-0.5">
            {workspaces.map((ws) => {
              const isSelected = ws._id === activeWorkspaceId;
              return (
                <Link
                  key={ws._id}
                  to={`/workspaces/${ws._id}`}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] transition-colors',
                    isSelected
                      ? 'bg-surface border border-line text-ink font-semibold shadow-soft'
                      : 'text-ink-secondary hover:bg-hover hover:text-ink'
                  )}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: ws.accentColor || '#0f766e' }}
                  />
                  <span className="truncate flex-1">{ws.name}</span>
                  {isSelected && <ChevronRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />}
                </Link>
              );
            })}
            {workspaces.length === 0 && (
              <button
                type="button"
                onClick={() => setWsModalOpen(true)}
                className="w-full text-left px-3 py-2 rounded-lg border border-dashed border-line-strong text-xs text-ink-muted hover:text-brand hover:border-brand transition-colors"
              >
                + Create your first workspace
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-line space-y-2 shrink-0">
        <div className="flex items-center justify-between px-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
            <span
              className={cn(
                'w-1.5 h-1.5 rounded-full',
                connected ? 'bg-emerald-500' : 'bg-amber-500'
              )}
            />
            {connected ? 'Live sync active' : 'Reconnecting…'}
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-1.5 rounded-md text-ink-secondary hover:bg-hover hover:text-ink transition-colors"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-surface border border-line">
          <Avatar user={user} size="sm" online={connected} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink truncate">{user?.name}</p>
            <p className="text-[11px] text-ink-muted truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="p-1.5 rounded-md text-ink-muted hover:text-rose-600 hover:bg-hover transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-app text-ink">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full shadow-modal z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-surface/90 backdrop-blur border-b border-line px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-ink-secondary hover:bg-subtle"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {title && (
                <h1 className="text-[16px] sm:text-[17px] font-bold text-ink truncate leading-tight">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="text-xs text-ink-muted truncate hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {actions}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative"
            >
              <Bell className="w-4 h-4" />
              {counts.unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand" />
              )}
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      <CreateWorkspaceModal
        open={wsModalOpen}
        onClose={() => setWsModalOpen(false)}
        onCreated={async (ws) => {
          await fetchWorkspaces();
          navigate(`/workspaces/${ws._id}`);
        }}
      />
    </div>
  );
}
