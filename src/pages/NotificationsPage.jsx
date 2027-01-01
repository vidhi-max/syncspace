import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Trash2, Check, X } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useWorkspaces } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Badge, Button, EmptyState, Skeleton } from '../components/ui';
import { timeAgo } from '../utils/format';

const TYPE_LABELS = {
  workspace_invite: 'Invite',
  new_message: 'Message',
  document_update: 'Document',
  project_assignment: 'Project',
  member_activity: 'Team',
};

export default function NotificationsPage() {
  const { setUnreadNotifications, refreshMe } = useAuth();
  const { fetchWorkspaces } = useWorkspaces();
  const toast = useToast();

  const [notifications, setNotifications] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [nRes, iRes] = await Promise.all([
        api.get('/notifications', { params: { unreadOnly: unreadOnly ? 'true' : 'false' } }),
        api.get('/workspaces/invitations/mine'),
      ]);
      setNotifications(nRes.data.data.notifications || []);
      setUnreadNotifications(nRes.data.data.unreadCount ?? 0);
      setInvitations(iRes.data.data.invitations || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, setUnreadNotifications, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id) => {
    try {
      const { data } = await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadNotifications(data.data.unreadCount);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifications(0);
      toast.success('All notifications marked as read.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const removeNotif = async (id) => {
    try {
      const { data } = await api.delete(`/notifications/${id}`);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      setUnreadNotifications(data.data.unreadCount);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const respondInvite = async (invitationId, action) => {
    try {
      const { data } = await api.post(`/workspaces/invitations/${invitationId}/${action}`);
      toast.success(data.message);
      await Promise.all([load(), fetchWorkspaces(), refreshMe()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Notifications"
      subtitle="Stay updated on invitations, messages, document edits, and project assignments."
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant={unreadOnly ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setUnreadOnly((v) => !v)}
          >
            {unreadOnly ? 'Showing unread' : 'Unread only'}
          </Button>
          <Button variant="secondary" size="sm" onClick={markAllRead}>
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </Button>
        </div>
      }
    >
      <div className="max-w-3xl space-y-6">
        {invitations.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-ink">Pending workspace invitations</h2>
            <div className="space-y-2">
              {invitations.map((inv) => (
                <div
                  key={inv._id}
                  className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-brand/30"
                >
                  <div>
                    <p className="text-sm font-bold text-ink">{inv.workspace?.name}</p>
                    <p className="text-xs text-ink-muted">
                      Invited by {inv.invitedBy?.name} as {inv.role} · {timeAgo(inv.createdAt)}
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
          </section>
        )}

        <section className="space-y-2.5">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title={unreadOnly ? 'All caught up!' : 'No notifications yet'}
              description="Invitations, direct messages, document updates, and project assignments will show up here."
            />
          ) : (
            <div className="surface-card divide-y divide-line overflow-hidden">
              {notifications.map((n) => (
                <div
                  key={n._id}
                  className={`p-4 flex items-start gap-3 transition-colors ${
                    n.isRead ? 'bg-surface' : 'bg-brand-soft/30'
                  }`}
                >
                  <Avatar user={n.actor} name={n.actor?.name || 'S'} size="sm" className="mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {!n.isRead && <span className="w-2 h-2 rounded-full bg-brand shrink-0" />}
                      <p className="text-sm font-semibold text-ink">{n.title}</p>
                      <Badge className="bg-subtle text-ink-secondary">
                        {TYPE_LABELS[n.type] || n.type}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary mt-0.5">{n.message}</p>
                    <div className="flex items-center gap-3 mt-1.5 text-[11px] text-ink-muted">
                      <span>{timeAgo(n.createdAt)}</span>
                      {n.link && (
                        <Link
                          to={n.link}
                          onClick={() => !n.isRead && markRead(n._id)}
                          className="text-brand font-medium hover:underline"
                        >
                          Open
                        </Link>
                      )}
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => markRead(n._id)}
                          className="hover:text-ink font-medium"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeNotif(n._id)}
                    className="p-1.5 rounded text-ink-muted hover:text-rose-600"
                    aria-label="Delete notification"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
