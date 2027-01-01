import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  FolderKanban,
  FileText,
  MessageSquare,
  CalendarClock,
  Plus,
  ArrowRight,
  Check,
  X,
  Activity,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useWorkspaces } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Badge, Button, EmptyState, Skeleton } from '../components/ui';
import { CreateWorkspaceModal } from '../components/workspace/CreateWorkspaceModal';
import { formatDeadlineLabel, ROLE_META, STATUS_META, timeAgo } from '../utils/format';

export default function DashboardPage() {
  const { user, refreshMe } = useAuth();
  const { fetchWorkspaces } = useWorkspaces();
  const toast = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [wsModalOpen, setWsModalOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get('/dashboard');
      setData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const respondInvite = async (invitationId, action) => {
    try {
      const res = await api.post(`/workspaces/invitations/${invitationId}/${action}`);
      toast.success(res.data.message);
      await Promise.all([loadDashboard(), fetchWorkspaces(), refreshMe()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const firstName = user?.name?.split(' ')[0] || 'there';
  const metrics = data?.metrics || {};
  const firstWorkspaceId = data?.workspaces?.[0]?._id;

  const statCards = [
    {
      label: 'Total workspaces',
      value: metrics.totalWorkspaces ?? 0,
      icon: Briefcase,
      hint: 'Member across teams',
    },
    {
      label: 'Active projects',
      value: metrics.activeProjects ?? 0,
      icon: FolderKanban,
      hint: 'Planning & in progress',
    },
    {
      label: 'Unread messages',
      value: metrics.unreadMessages ?? 0,
      icon: MessageSquare,
      hint: 'Channels & direct messages',
    },
    {
      label: 'Documents',
      value: metrics.totalDocuments ?? 0,
      icon: FileText,
      hint: `${metrics.sharedResources ?? 0} shared resources`,
    },
  ];

  return (
    <AppShell
      title={`Good to see you, ${firstName}`}
      subtitle="Here is what is happening across your SyncSpace teams."
      actions={
        <Button size="sm" onClick={() => setWsModalOpen(true)}>
          <Plus className="w-4 h-4" />
          New workspace
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Pending Invitations Banner */}
        {data?.pendingInvitations?.length > 0 && (
          <div className="surface-card p-4 border-brand/40 bg-brand-soft/40 space-y-3">
            <h2 className="text-sm font-bold text-ink">Pending workspace invitations</h2>
            <div className="space-y-2">
              {data.pendingInvitations.map((inv) => (
                <div
                  key={inv._id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface border border-line rounded-lg px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {inv.workspace?.name}
                      <span className="ml-2 font-normal text-ink-muted text-xs">
                        invited by {inv.invitedBy?.name} as {inv.role}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => respondInvite(inv._id, 'accept')}>
                      <Check className="w-3.5 h-3.5" /> Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => respondInvite(inv._id, 'reject')}
                    >
                      <X className="w-3.5 h-3.5" /> Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Metrics Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map(({ label, value, icon: Icon, hint }) => (
            <div key={label} className="surface-card p-4 sm:p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ink-muted">{label}</span>
                <span className="w-8 h-8 rounded-lg bg-brand-soft text-brand flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              {loading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-ink">{value}</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">{hint}</p>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Quick actions */}
        {firstWorkspaceId && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-ink-muted mr-1">Quick actions:</span>
            <Link to={`/workspaces/${firstWorkspaceId}`}>
              <Button variant="secondary" size="sm">
                <FolderKanban className="w-3.5 h-3.5" /> Open workspace
              </Button>
            </Link>
            <Link to={`/workspaces/${firstWorkspaceId}/documents`}>
              <Button variant="secondary" size="sm">
                <FileText className="w-3.5 h-3.5" /> Collaborative docs
              </Button>
            </Link>
            <Link to={`/workspaces/${firstWorkspaceId}/chat`}>
              <Button variant="secondary" size="sm">
                <MessageSquare className="w-3.5 h-3.5" /> Team chat
              </Button>
            </Link>
          </div>
        )}

        {!loading && data?.workspaces?.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="Create your first workspace"
            description="Workspaces bring together your projects, collaborative specs, channels, and shared files."
            action={
              <Button onClick={() => setWsModalOpen(true)}>
                <Plus className="w-4 h-4" /> Create workspace
              </Button>
            }
          />
        ) : (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Left column */}
            <div className="lg:col-span-8 space-y-6">
              {/* Active Projects */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink">Active projects</h2>
                  {firstWorkspaceId && (
                    <Link
                      to={`/workspaces/${firstWorkspaceId}`}
                      className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-1"
                    >
                      View all <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                </div>

                {loading ? (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {[1, 2, 3, 4].map((i) => (
                      <Skeleton key={i} className="h-28 rounded-xl" />
                    ))}
                  </div>
                ) : data?.activeProjects?.length > 0 ? (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {data.activeProjects.map((proj) => {
                      const sm = STATUS_META[proj.status] || STATUS_META.active;
                      return (
                        <Link
                          key={proj._id}
                          to={`/workspaces/${proj.workspace?._id}/projects/${proj._id}`}
                          className="surface-card p-4 hover:border-line-strong transition-colors flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="font-mono text-[11px] font-semibold text-ink-muted">
                                {proj.key || 'PRJ'} · {proj.workspace?.name}
                              </span>
                              <Badge className={sm.className}>{sm.label}</Badge>
                            </div>
                            <h3 className="text-sm font-bold text-ink truncate">{proj.name}</h3>
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-ink-muted">
                              <span>Progress</span>
                              <span className="font-semibold text-ink">{proj.progress ?? 0}%</span>
                            </div>
                            <div className="h-1.5 bg-subtle rounded-full overflow-hidden">
                              <div
                                className="h-full bg-brand rounded-full transition-all"
                                style={{ width: `${proj.progress ?? 0}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <div className="flex -space-x-1.5">
                                {(proj.members || []).slice(0, 4).map((m) => (
                                  <Avatar key={m._id} user={m} size="xs" className="ring-2 ring-surface" />
                                ))}
                              </div>
                              {proj.deadline && (
                                <span className="text-[11px] text-ink-muted">
                                  {formatDeadlineLabel(proj.deadline)}
                                </span>
                              )}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    icon={FolderKanban}
                    title="No active projects yet"
                    description="Create a project inside one of your workspaces to track goals and deadlines."
                  />
                )}
              </section>

              {/* Recent Documents */}
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-ink">Recent documents</h2>
                <div className="surface-card divide-y divide-line overflow-hidden">
                  {loading ? (
                    <div className="p-4 space-y-3">
                      <Skeleton className="h-10" />
                      <Skeleton className="h-10" />
                    </div>
                  ) : data?.recentDocuments?.length > 0 ? (
                    data.recentDocuments.map((doc) => (
                      <Link
                        key={doc._id}
                        to={`/workspaces/${doc.workspace?._id}/documents/${doc._id}`}
                        className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-subtle/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink truncate">{doc.title}</p>
                            <p className="text-xs text-ink-muted truncate">
                              {doc.workspace?.name}
                              {doc.project?.name ? ` · ${doc.project.name}` : ''}
                              {' · '}v{doc.version}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs text-ink-muted shrink-0 hidden sm:inline">
                          {timeAgo(doc.updatedAt)}
                        </span>
                      </Link>
                    ))
                  ) : (
                    <p className="p-6 text-center text-xs text-ink-muted">
                      No documents yet. Start writing a collaborative spec inside a workspace.
                    </p>
                  )}
                </div>
              </section>
            </div>

            {/* Right column */}
            <div className="lg:col-span-4 space-y-6">
              {/* Upcoming Deadlines */}
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-brand" /> Upcoming deadlines
                </h2>
                <div className="surface-card divide-y divide-line">
                  {loading ? (
                    <div className="p-4 space-y-2.5">
                      <Skeleton className="h-9" />
                      <Skeleton className="h-9" />
                    </div>
                  ) : data?.upcomingDeadlines?.length > 0 ? (
                    data.upcomingDeadlines.map((p) => (
                      <Link
                        key={p._id}
                        to={`/workspaces/${p.workspace?._id}/projects/${p._id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-subtle/70 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink truncate">{p.name}</p>
                          <p className="text-[11px] text-ink-muted truncate">{p.workspace?.name}</p>
                        </div>
                        <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                          {formatDeadlineLabel(p.deadline)}
                        </span>
                      </Link>
                    ))
                  ) : (
                    <p className="p-5 text-center text-xs text-ink-muted">
                      No deadlines in the next 30 days.
                    </p>
                  )}
                </div>
              </section>

              {/* Workspaces Quick List */}
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-ink">Your workspaces</h2>
                <div className="surface-card divide-y divide-line">
                  {(data?.workspaces || []).map((ws) => {
                    const rm = ROLE_META[ws.role] || ROLE_META.member;
                    return (
                      <Link
                        key={ws._id}
                        to={`/workspaces/${ws._id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-subtle/70 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded shrink-0"
                            style={{ backgroundColor: ws.accentColor || '#0f766e' }}
                          />
                          <span className="text-xs font-semibold text-ink truncate">{ws.name}</span>
                        </div>
                        <Badge className={rm.className}>{rm.label}</Badge>
                      </Link>
                    );
                  })}
                </div>
              </section>

              {/* Recent Team Activity */}
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <Activity className="w-4 h-4 text-brand" /> Recent team activity
                </h2>
                <div className="surface-card divide-y divide-line max-h-[360px] overflow-y-auto">
                  {data?.recentActivity?.length > 0 ? (
                    data.recentActivity.map((act) => (
                      <div key={act._id} className="px-4 py-3 flex items-start gap-2.5">
                        <Avatar user={act.actor} size="xs" className="mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-ink leading-snug">{act.summary}</p>
                          <p className="text-[11px] text-ink-muted mt-0.5">
                            {act.workspace?.name} · {timeAgo(act.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="p-5 text-center text-xs text-ink-muted">No recent activity yet.</p>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>

      <CreateWorkspaceModal
        open={wsModalOpen}
        onClose={() => setWsModalOpen(false)}
        onCreated={async (ws) => {
          await fetchWorkspaces();
          navigate(`/workspaces/${ws._id}`);
        }}
      />
    </AppShell>
  );
}
