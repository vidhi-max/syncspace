import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Archive,
  Trash2,
  Plus,
  FileText,
  Paperclip,
  Download,
  ExternalLink,
  Calendar,
  Save,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useWorkspaces } from '../context/WorkspaceContext';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Badge, Button, Skeleton } from '../components/ui';
import { UploadResourceModal } from '../components/resource/UploadResourceModal';
import { formatDate, formatFileSize, STATUS_META, timeAgo } from '../utils/format';

export default function ProjectDetailsPage() {
  const { workspaceId, projectId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { workspaces } = useWorkspaces();

  const [data, setData] = useState(null);
  const [wsMembers, setWsMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    status: 'active',
    priority: 'medium',
    progress: 0,
    deadline: '',
    members: [],
  });

  const wsRole = workspaces.find((w) => w._id === workspaceId)?.role || 'viewer';
  const canEdit = ['owner', 'admin', 'member'].includes(wsRole);
  const canDelete = ['owner', 'admin'].includes(wsRole);

  const loadProject = useCallback(async () => {
    try {
      const [projRes, memRes] = await Promise.all([
        api.get(`/workspaces/${workspaceId}/projects/${projectId}`),
        api.get(`/workspaces/${workspaceId}/members`),
      ]);
      const p = projRes.data.data.project;
      setData(projRes.data.data);
      setWsMembers(memRes.data.data.members || []);
      setForm({
        name: p.name || '',
        description: p.description || '',
        status: p.status || 'active',
        priority: p.priority || 'medium',
        progress: p.progress ?? 0,
        deadline: p.deadline ? new Date(p.deadline).toISOString().slice(0, 10) : '',
        members: (p.members || []).map((m) => m._id),
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, projectId, toast]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.patch(`/workspaces/${workspaceId}/projects/${projectId}`, {
        name: form.name.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        progress: Number(form.progress),
        deadline: form.deadline || null,
        members: form.members,
      });
      toast.success('Project updated.');
      loadProject();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async () => {
    const nextStatus = form.status === 'archived' ? 'active' : 'archived';
    try {
      await api.patch(`/workspaces/${workspaceId}/projects/${projectId}`, { status: nextStatus });
      toast.success(nextStatus === 'archived' ? 'Project archived.' : 'Project restored.');
      loadProject();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this project? Linked documents and files will be preserved.')) return;
    try {
      await api.delete(`/workspaces/${workspaceId}/projects/${projectId}`);
      toast.success('Project deleted.');
      navigate(`/workspaces/${workspaceId}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleCreateDoc = async () => {
    try {
      const { data: res } = await api.post(`/workspaces/${workspaceId}/documents`, {
        title: `${form.name} — Spec`,
        project: projectId,
      });
      navigate(`/workspaces/${workspaceId}/documents/${res.data.document._id}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDownload = async (res) => {
    try {
      const response = await api.get(`/resources/${res._id}/download`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = res.originalName || res.title;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const toggleMember = (userId) => {
    setForm((prev) => ({
      ...prev,
      members: prev.members.includes(userId)
        ? prev.members.filter((id) => id !== userId)
        : [...prev.members, userId],
    }));
  };

  const project = data?.project;

  return (
    <AppShell
      title={project?.name || 'Project'}
      subtitle={project?.key ? `Key: ${project.key}` : ''}
      actions={
        <div className="flex items-center gap-2">
          <Link to={`/workspaces/${workspaceId}`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4" /> Back
            </Button>
          </Link>
          {canEdit && (
            <Button variant="secondary" size="sm" onClick={handleArchiveToggle}>
              <Archive className="w-3.5 h-3.5" />
              {form.status === 'archived' ? 'Restore' : 'Archive'}
            </Button>
          )}
          {canDelete && (
            <Button variant="dangerSoft" size="sm" onClick={handleDelete}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      }
    >
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            {/* Project overview editor */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <Badge className={STATUS_META[form.status]?.className || STATUS_META.active.className}>
                  {STATUS_META[form.status]?.label || form.status}
                </Badge>
                {canEdit && (
                  <Button size="sm" loading={saving} onClick={handleSave}>
                    <Save className="w-3.5 h-3.5" /> Save changes
                  </Button>
                )}
              </div>

              <input
                disabled={!canEdit}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full text-xl font-display font-bold bg-transparent text-ink focus:outline-none border-b border-transparent focus:border-brand pb-1"
              />

              <textarea
                disabled={!canEdit}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe goals, scope, and success criteria…"
                className="input-field min-h-[100px]"
              />

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ink-secondary">Status</label>
                  <select
                    disabled={!canEdit}
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="input-field"
                  >
                    <option value="planning">Planning</option>
                    <option value="active">Active</option>
                    <option value="on_hold">On Hold</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ink-secondary">Priority</label>
                  <select
                    disabled={!canEdit}
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="input-field"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ink-secondary flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Deadline
                  </label>
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-ink-secondary">Completion progress</span>
                  <span className="font-bold text-brand">{form.progress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={!canEdit}
                  value={form.progress}
                  onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })}
                  className="w-full accent-teal-600 cursor-pointer"
                />
              </div>
            </div>

            {/* Project Documents */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand" /> Documents ({data?.documents?.length || 0})
                </h2>
                {canEdit && (
                  <Button size="sm" variant="secondary" onClick={handleCreateDoc}>
                    <Plus className="w-3.5 h-3.5" /> New doc
                  </Button>
                )}
              </div>
              <div className="surface-card divide-y divide-line">
                {data?.documents?.length > 0 ? (
                  data.documents.map((doc) => (
                    <Link
                      key={doc._id}
                      to={`/workspaces/${workspaceId}/documents/${doc._id}`}
                      className="flex items-center justify-between px-4 py-3 hover:bg-subtle/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{doc.title}</p>
                        <p className="text-xs text-ink-muted">
                          v{doc.version} · updated {timeAgo(doc.updatedAt)}
                        </p>
                      </div>
                      <span className="text-xs text-ink-muted">{doc.lastEditedBy?.name}</span>
                    </Link>
                  ))
                ) : (
                  <p className="p-5 text-center text-xs text-ink-muted">
                    No documents linked to this project yet.
                  </p>
                )}
              </div>
            </section>

            {/* Project Resources */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-brand" /> Resources ({data?.resources?.length || 0})
                </h2>
                {canEdit && (
                  <Button size="sm" variant="secondary" onClick={() => setUploadOpen(true)}>
                    <Plus className="w-3.5 h-3.5" /> Add resource
                  </Button>
                )}
              </div>
              <div className="surface-card divide-y divide-line">
                {data?.resources?.length > 0 ? (
                  data.resources.map((r) => (
                    <div key={r._id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{r.title}</p>
                        <p className="text-xs text-ink-muted">
                          {r.kind === 'file' ? formatFileSize(r.size) : r.url} · {r.uploadedBy?.name}
                        </p>
                      </div>
                      {r.kind === 'file' ? (
                        <Button size="sm" variant="ghost" onClick={() => handleDownload(r)}>
                          <Download className="w-4 h-4" />
                        </Button>
                      ) : (
                        <a href={r.url} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="ghost">
                            <ExternalLink className="w-4 h-4" />
                          </Button>
                        </a>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="p-5 text-center text-xs text-ink-muted">
                    No shared files or links yet.
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Right sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <div className="surface-card p-4 space-y-3">
              <h2 className="text-sm font-bold text-ink">Assigned members</h2>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {wsMembers.map((m) => {
                  const u = m.user;
                  if (!u) return null;
                  const assigned = form.members.includes(u._id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => toggleMember(u._id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                        assigned
                          ? 'bg-brand-soft border-brand/40 text-ink'
                          : 'bg-surface border-line text-ink-secondary hover:bg-subtle'
                      } disabled:cursor-default`}
                    >
                      <Avatar user={u} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{u.name}</p>
                        <p className="text-[11px] text-ink-muted truncate">{m.role}</p>
                      </div>
                      {assigned && (
                        <span className="text-[10px] font-bold text-brand uppercase">Assigned</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {project?.createdAt && (
                <p className="text-[11px] text-ink-muted pt-2 border-t border-line">
                  Created {formatDate(project.createdAt)} by {project.createdBy?.name}
                </p>
              )}
            </div>

            <div className="surface-card p-4 space-y-3">
              <h2 className="text-sm font-bold text-ink">Project activity</h2>
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {data?.activity?.length > 0 ? (
                  data.activity.map((a) => (
                    <div key={a._id} className="flex items-start gap-2.5">
                      <Avatar user={a.actor} size="xs" className="mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs text-ink leading-snug">{a.summary}</p>
                        <p className="text-[11px] text-ink-muted mt-0.5">{timeAgo(a.createdAt)}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-ink-muted text-center py-2">No activity yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <UploadResourceModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        workspaceId={workspaceId}
        projects={project ? [project] : []}
        defaultProject={projectId}
        onAdded={loadProject}
      />
    </AppShell>
  );
}
