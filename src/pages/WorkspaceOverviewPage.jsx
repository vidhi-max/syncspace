import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  UserPlus,
  FolderKanban,
  FileText,
  Users,
  Search,
  Calendar,
  Settings,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { useDebounce } from '../hooks/useDebounce';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Badge, Button, EmptyState, Skeleton } from '../components/ui';
import { CreateProjectModal } from '../components/project/CreateProjectModal';
import { InviteMemberModal } from '../components/workspace/InviteMemberModal';
import { formatDeadlineLabel, PRIORITY_META, ROLE_META, STATUS_META, timeAgo } from '../utils/format';

export default function WorkspaceOverviewPage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { onlineUserIds, socket } = useSocket();

  const [details, setDetails] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const { data } = await api.get(`/workspaces/${workspaceId}`);
      setDetails(data.data);
      socket?.emit('presence:request', workspaceId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, toast, socket]);

  const loadProjects = useCallback(async () => {
    try {
      const params = { includeArchived: statusFilter === 'archived' ? 'true' : 'false' };
      if (statusFilter !== 'all') params.status = statusFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      const { data } = await api.get(`/workspaces/${workspaceId}/projects`, { params });
      setProjects(data.data.projects || []);
    } catch {
      // handled on workspace load
    }
  }, [workspaceId, statusFilter, debouncedSearch]);

  useEffect(() => {
    setLoading(true);
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleQuickNewDoc = async () => {
    try {
      const { data } = await api.post(`/workspaces/${workspaceId}/documents`, {
        title: 'Untitled Document',
      });
      navigate(`/workspaces/${workspaceId}/documents/${data.data.document._id}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const ws = details?.workspace;
  const members = details?.members || [];
  const role = ws?.role || 'viewer';
  const canCreate = ['owner', 'admin', 'member'].includes(role);
  const canInvite = ['owner', 'admin'].includes(role) || (role === 'member' && ws?.settings?.allowMemberInvites);

  return (
    <AppShell
      title={ws?.name || 'Workspace'}
      subtitle={ws?.description || 'Projects, documentation, members, and activity'}
      actions={
        <div className="flex items-center gap-2">
          {canInvite && (
            <Button variant="secondary" size="sm" onClick={() => setInviteModalOpen(true)}>
              <UserPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Invite</span>
            </Button>
          )}
          {canCreate && (
            <Button size="sm" onClick={() => setProjectModalOpen(true)}>
              <Plus className="w-4 h-4" />
              New project
            </Button>
          )}
        </div>
      }
    >
      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Quick workspace summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="surface-card p-4">
              <p className="text-xs text-ink-muted">Your role</p>
              <div className="mt-2">
                <Badge className={ROLE_META[role]?.className || ROLE_META.member.className}>
                  {ROLE_META[role]?.label || role}
                </Badge>
              </div>
            </div>
            <div className="surface-card p-4">
              <p className="text-xs text-ink-muted">Team members</p>
              <p className="font-display text-2xl font-bold text-ink mt-1">{members.length}</p>
            </div>
            <div className="surface-card p-4">
              <p className="text-xs text-ink-muted">Active projects</p>
              <p className="font-display text-2xl font-bold text-ink mt-1">
                {details?.stats?.projects ?? 0}
              </p>
            </div>
            <div className="surface-card p-4">
              <p className="text-xs text-ink-muted">Shared resources</p>
              <p className="font-display text-2xl font-bold text-ink mt-1">
                {details?.stats?.resources ?? 0}
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Projects area */}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-subtle border border-line overflow-x-auto">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'active', label: 'Active' },
                    { key: 'planning', label: 'Planning' },
                    { key: 'completed', label: 'Completed' },
                    { key: 'archived', label: 'Archived' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        statusFilter === tab.key
                          ? 'bg-surface text-ink shadow-soft'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className="input-field pl-8 py-1.5 text-xs"
                    placeholder="Search projects…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              {projects.length === 0 ? (
                <EmptyState
                  icon={FolderKanban}
                  title="No projects found"
                  description={
                    canCreate
                      ? 'Create a project to organize specifications, deadlines, and team assignments.'
                      : 'No projects match this filter yet.'
                  }
                  action={
                    canCreate && (
                      <Button size="sm" onClick={() => setProjectModalOpen(true)}>
                        <Plus className="w-4 h-4" /> Create project
                      </Button>
                    )
                  }
                />
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {projects.map((p) => {
                    const sm = STATUS_META[p.status] || STATUS_META.active;
                    const pm = PRIORITY_META[p.priority] || PRIORITY_META.medium;
                    return (
                      <Link
                        key={p._id}
                        to={`/workspaces/${workspaceId}/projects/${p._id}`}
                        className="surface-card p-5 hover:border-line-strong transition-colors flex flex-col gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-subtle text-ink-secondary">
                            {p.key || 'PRJ'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className={`text-[11px] font-semibold ${pm.className}`}>
                              {pm.label}
                            </span>
                            <Badge className={sm.className}>{sm.label}</Badge>
                          </div>
                        </div>

                        <div>
                          <h3 className="text-sm font-bold text-ink">{p.name}</h3>
                          {p.description && (
                            <p className="text-xs text-ink-secondary mt-1 line-clamp-2 leading-relaxed">
                              {p.description}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5 mt-auto pt-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-ink-muted">Progress</span>
                            <span className="font-semibold text-ink">{p.progress ?? 0}%</span>
                          </div>
                          <div className="h-1.5 bg-subtle rounded-full overflow-hidden">
                            <div
                              className="h-full bg-brand rounded-full"
                              style={{ width: `${p.progress ?? 0}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-line text-[11px] text-ink-muted">
                          <div className="flex items-center gap-2">
                            <div className="flex -space-x-1.5">
                              {(p.members || []).slice(0, 3).map((m) => (
                                <Avatar key={m._id} user={m} size="xs" className="ring-2 ring-surface" />
                              ))}
                            </div>
                            <span>{p.counts?.documents ?? 0} docs</span>
                          </div>
                          {p.deadline && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDeadlineLabel(p.deadline)}
                            </span>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}

              {/* Recent workspace documents */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink">Recent documents</h2>
                  {canCreate && (
                    <Button variant="ghost" size="sm" onClick={handleQuickNewDoc}>
                      <Plus className="w-3.5 h-3.5" /> New doc
                    </Button>
                  )}
                </div>
                <div className="surface-card divide-y divide-line">
                  {details?.recentDocuments?.length > 0 ? (
                    details.recentDocuments.map((doc) => (
                      <Link
                        key={doc._id}
                        to={`/workspaces/${workspaceId}/documents/${doc._id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-subtle/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="w-4 h-4 text-brand shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink truncate">{doc.title}</p>
                            <p className="text-xs text-ink-muted truncate">
                              v{doc.version} · edited {timeAgo(doc.updatedAt)}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs text-ink-muted shrink-0">
                          {doc.lastEditedBy?.name}
                        </span>
                      </Link>
                    ))
                  ) : (
                    <p className="p-5 text-center text-xs text-ink-muted">No documents yet.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Sidebar: Members + Activity */}
            <div className="lg:col-span-4 space-y-6">
              <div className="surface-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                    <Users className="w-4 h-4 text-brand" /> Team ({members.length})
                  </h2>
                  <Link
                    to={`/workspaces/${workspaceId}/settings`}
                    className="text-xs text-ink-muted hover:text-brand inline-flex items-center gap-1"
                  >
                    <Settings className="w-3.5 h-3.5" /> Manage
                  </Link>
                </div>
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {members.map((m) => {
                    const u = m.user;
                    if (!u) return null;
                    const isOnline = onlineUserIds.has(String(u._id)) || u.isOnline;
                    const rm = ROLE_META[m.role] || ROLE_META.member;
                    return (
                      <div key={m._id} className="flex items-center gap-2.5">
                        <Avatar user={u} size="sm" online={isOnline} />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-ink truncate">{u.name}</p>
                          <p className="text-[11px] text-ink-muted truncate">
                            {u.jobTitle || u.email}
                          </p>
                        </div>
                        <Badge className={rm.className}>{rm.label}</Badge>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="surface-card p-4 space-y-3">
                <h2 className="text-sm font-bold text-ink">Activity log</h2>
                <div className="space-y-3 max-h-80 overflow-y-auto">
                  {details?.recentActivity?.length > 0 ? (
                    details.recentActivity.map((act) => (
                      <div key={act._id} className="flex items-start gap-2.5">
                        <Avatar user={act.actor} size="xs" className="mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-ink leading-snug">{act.summary}</p>
                          <p className="text-[11px] text-ink-muted mt-0.5">
                            {timeAgo(act.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-ink-muted text-center py-3">No activity recorded.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <CreateProjectModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        workspaceId={workspaceId}
        members={members}
        onCreated={() => {
          loadProjects();
          loadWorkspace();
        }}
      />

      <InviteMemberModal
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        workspaceId={workspaceId}
        userRole={role}
        onInvited={loadWorkspace}
      />
    </AppShell>
  );
}
