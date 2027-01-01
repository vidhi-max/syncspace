import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Save, Trash2, UserPlus, LogOut, Shield } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useWorkspaces } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Badge, Button, Input, Skeleton, Textarea } from '../components/ui';
import { InviteMemberModal } from '../components/workspace/InviteMemberModal';
import { ROLE_META, timeAgo } from '../utils/format';

const ACCENTS = ['#0f766e', '#0369a1', '#b45309', '#be123c', '#334155', '#15803d'];

export default function WorkspaceSettingsPage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { fetchWorkspaces } = useWorkspaces();
  const toast = useToast();

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    accentColor: '#0f766e',
    allowMemberInvites: false,
    defaultDocPermission: 'edit',
  });

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/workspaces/${workspaceId}`);
      setDetails(data.data);
      const ws = data.data.workspace;
      setForm({
        name: ws.name || '',
        description: ws.description || '',
        accentColor: ws.accentColor || '#0f766e',
        allowMemberInvites: Boolean(ws.settings?.allowMemberInvites),
        defaultDocPermission: ws.settings?.defaultDocPermission || 'edit',
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const role = details?.workspace?.role || 'viewer';
  const isOwner = role === 'owner';
  const isAdmin = isOwner || role === 'admin';

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch(`/workspaces/${workspaceId}`, {
        name: form.name.trim(),
        description: form.description.trim(),
        accentColor: form.accentColor,
        settings: {
          allowMemberInvites: form.allowMemberInvites,
          defaultDocPermission: form.defaultDocPermission,
        },
      });
      toast.success('Workspace settings saved.');
      await Promise.all([load(), fetchWorkspaces()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (memberUserId, nextRole) => {
    try {
      await api.patch(`/workspaces/${workspaceId}/members/${memberUserId}/role`, {
        role: nextRole,
      });
      toast.success('Member role updated.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleRemoveMember = async (memberUserId, isSelf = false) => {
    const promptText = isSelf
      ? 'Leave this workspace? You will need a new invitation to rejoin.'
      : 'Remove this member from the workspace?';
    if (!window.confirm(promptText)) return;
    try {
      await api.delete(`/workspaces/${workspaceId}/members/${memberUserId}`);
      toast.success(isSelf ? 'You left the workspace.' : 'Member removed.');
      await fetchWorkspaces();
      if (isSelf) navigate('/dashboard');
      else load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    try {
      await api.delete(`/workspaces/${workspaceId}/invitations/${invitationId}`);
      toast.success('Invitation revoked.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!window.confirm('Permanently delete this workspace and ALL of its projects, documents, and channels?')) return;
    try {
      await api.delete(`/workspaces/${workspaceId}`);
      toast.success('Workspace deleted.');
      await fetchWorkspaces();
      navigate('/dashboard');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Workspace settings"
      subtitle={details?.workspace?.name || ''}
      actions={
        isAdmin && (
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            <UserPlus className="w-3.5 h-3.5" /> Invite member
          </Button>
        )
      }
    >
      {loading ? (
        <div className="space-y-4 max-w-4xl">
          <Skeleton className="h-52" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-6 max-w-4xl">
          {/* General Settings */}
          <form onSubmit={handleSaveSettings} className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">General</h2>
              {isAdmin && (
                <Button type="submit" size="sm" loading={saving}>
                  <Save className="w-3.5 h-3.5" /> Save changes
                </Button>
              )}
            </div>

            <Input
              label="Workspace name"
              value={form.name}
              disabled={!isAdmin}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <Textarea
              label="Description"
              value={form.description}
              disabled={!isAdmin}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-ink-secondary">Accent color</span>
              <div className="flex items-center gap-2.5">
                {ACCENTS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setForm({ ...form, accentColor: hex })}
                    className={`w-7 h-7 rounded-lg transition-transform ${
                      form.accentColor === hex ? 'scale-110 ring-2 ring-offset-2 ring-offset-surface ring-ink' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-line">
              <label className="flex items-center gap-2.5 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.allowMemberInvites}
                  onChange={(e) => setForm({ ...form, allowMemberInvites: e.target.checked })}
                  className="accent-teal-600 w-4 h-4 rounded"
                />
                <span>Allow members to invite teammates</span>
              </label>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Default document permission
                </label>
                <select
                  disabled={!isAdmin}
                  value={form.defaultDocPermission}
                  onChange={(e) => setForm({ ...form, defaultDocPermission: e.target.value })}
                  className="input-field"
                >
                  <option value="edit">Can edit</option>
                  <option value="view">Can view</option>
                </select>
              </div>
            </div>
          </form>

          {/* Members & RBAC */}
          <section className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-line flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-ink flex items-center gap-2">
                  <Shield className="w-4 h-4 text-brand" /> Members & permissions
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Roles are strictly enforced across all APIs, Socket.IO rooms, and downloads.
                </p>
              </div>
              <span className="text-xs font-semibold text-ink-muted">
                {details?.members?.length || 0} members
              </span>
            </div>

            <div className="divide-y divide-line">
              {(details?.members || []).map((m) => {
                const u = m.user;
                if (!u) return null;
                const isSelf = u._id === user?._id;
                const canModifyRole =
                  isAdmin && m.role !== 'owner' && (isOwner || m.role !== 'admin');
                const canRemove =
                  (isSelf && m.role !== 'owner') ||
                  (isAdmin && m.role !== 'owner' && (isOwner || m.role !== 'admin'));

                return (
                  <div
                    key={m._id}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar user={u} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">
                          {u.name} {isSelf && <span className="text-xs text-ink-muted">(you)</span>}
                        </p>
                        <p className="text-xs text-ink-muted truncate">{u.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canModifyRole ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(u._id, e.target.value)}
                          className="input-field py-1.5 text-xs w-28"
                        >
                          {isOwner && <option value="admin">Admin</option>}
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <Badge className={ROLE_META[m.role]?.className}>
                          {ROLE_META[m.role]?.label || m.role}
                        </Badge>
                      )}

                      {canRemove && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMember(u._id, isSelf)}
                          className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          {isSelf ? <LogOut className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Pending Invitations */}
          {isAdmin && details?.invitations?.length > 0 && (
            <section className="surface-card overflow-hidden">
              <div className="px-6 py-4 border-b border-line">
                <h2 className="text-base font-bold text-ink">Pending invitations</h2>
              </div>
              <div className="divide-y divide-line">
                {details.invitations.map((inv) => (
                  <div key={inv._id} className="px-6 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{inv.email}</p>
                      <p className="text-xs text-ink-muted">
                        Role: {inv.role} · invited {timeAgo(inv.createdAt)}
                      </p>
                    </div>
                    <Button variant="dangerSoft" size="sm" onClick={() => handleRevokeInvite(inv._id)}>
                      Revoke
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Danger zone */}
          {isOwner && (
            <section className="surface-card p-6 border-rose-200 dark:border-rose-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-rose-700 dark:text-rose-400">Danger zone</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Permanently delete this workspace and all projects, documents, channels, and resources.
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={handleDeleteWorkspace}>
                <Trash2 className="w-3.5 h-3.5" /> Delete workspace
              </Button>
            </section>
          )}
        </div>
      )}

      <InviteMemberModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        workspaceId={workspaceId}
        userRole={role}
        onInvited={load}
      />
    </AppShell>
  );
}
