import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Paperclip,
  Plus,
  Search,
  Download,
  ExternalLink,
  Trash2,
  File as FileIcon,
  Link as LinkIcon,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useWorkspaces } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { useDebounce } from '../hooks/useDebounce';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Badge, Button, EmptyState, Skeleton } from '../components/ui';
import { UploadResourceModal } from '../components/resource/UploadResourceModal';
import { formatFileSize, timeAgo } from '../utils/format';

export default function SharedResourcesPage() {
  const { workspaceId } = useParams();
  const { workspaces } = useWorkspaces();
  const { user } = useAuth();
  const toast = useToast();

  const [resources, setResources] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const debouncedSearch = useDebounce(search, 250);
  const wsRole = workspaces.find((w) => w._id === workspaceId)?.role || 'viewer';
  const canShare = ['owner', 'admin', 'member'].includes(wsRole);

  const load = useCallback(async () => {
    try {
      const params = {};
      if (kindFilter) params.kind = kindFilter;
      if (projectFilter) params.projectId = projectFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();

      const [resRes, projRes] = await Promise.all([
        api.get(`/workspaces/${workspaceId}/resources`, { params }),
        api.get(`/workspaces/${workspaceId}/projects`),
      ]);
      setResources(resRes.data.data.resources || []);
      setProjects(projRes.data.data.projects || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, kindFilter, projectFilter, debouncedSearch, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDownload = async (r) => {
    try {
      const response = await api.get(`/resources/${r._id}/download`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = r.originalName || r.title;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async (r) => {
    if (!window.confirm(`Remove "${r.title}"?`)) return;
    try {
      await api.delete(`/resources/${r._id}`);
      toast.success('Resource removed.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Shared Resources"
      subtitle="Validated file uploads and technical reference links organized by project."
      actions={
        canShare && (
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Share resource
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="input-field pl-9"
              placeholder="Search files, links, descriptions, or tags…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value)}
            className="input-field sm:w-36"
          >
            <option value="">All types</option>
            <option value="file">Files</option>
            <option value="link">Links</option>
          </select>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="input-field sm:w-48"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}
          </div>
        ) : resources.length === 0 ? (
          <EmptyState
            icon={Paperclip}
            title="No resources shared yet"
            description="Upload architecture PDFs, assets, specs, or bookmark helpful links for your team."
            action={
              canShare && (
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="w-4 h-4" /> Share resource
                </Button>
              )
            }
          />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {resources.map((r) => {
              const canDelete =
                ['owner', 'admin'].includes(wsRole) ||
                String(r.uploadedBy?._id) === String(user?._id);
              return (
                <div key={r._id} className="surface-card p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
                      {r.kind === 'file' ? <FileIcon className="w-4 h-4" /> : <LinkIcon className="w-4 h-4" />}
                    </span>
                    <div className="flex items-center gap-1">
                      <Badge className="bg-subtle text-ink-secondary uppercase text-[10px]">
                        {r.kind}
                      </Badge>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 rounded text-ink-muted hover:text-rose-600"
                          aria-label="Delete resource"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-ink truncate">{r.title}</h3>
                    {r.description && (
                      <p className="text-xs text-ink-secondary mt-1 line-clamp-2">{r.description}</p>
                    )}
                    {r.project?.name && (
                      <span className="inline-block mt-2 font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-subtle text-ink-muted">
                        {r.project.name}
                      </span>
                    )}
                  </div>

                  <div className="mt-auto pt-3 border-t border-line flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 text-[11px] text-ink-muted">
                      <Avatar user={r.uploadedBy} size="xs" />
                      <span className="truncate">
                        {r.kind === 'file' ? formatFileSize(r.size) : timeAgo(r.createdAt)}
                      </span>
                    </div>
                    {r.kind === 'file' ? (
                      <Button size="sm" variant="secondary" onClick={() => handleDownload(r)}>
                        <Download className="w-3.5 h-3.5" /> Download
                      </Button>
                    ) : (
                      <a href={r.url} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="secondary">
                          <ExternalLink className="w-3.5 h-3.5" /> Open
                        </Button>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <UploadResourceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        workspaceId={workspaceId}
        projects={projects}
        onAdded={load}
      />
    </AppShell>
  );
}
