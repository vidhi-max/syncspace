import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileText, Plus, Search, Lock, Globe, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useWorkspaces } from '../context/WorkspaceContext';
import { useDebounce } from '../hooks/useDebounce';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Button, EmptyState, Skeleton } from '../components/ui';
import { timeAgo } from '../utils/format';

export default function DocumentsListPage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { workspaces } = useWorkspaces();

  const [docs, setDocs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const wsRole = workspaces.find((w) => w._id === workspaceId)?.role || 'viewer';
  const canCreate = ['owner', 'admin', 'member'].includes(wsRole);

  const load = useCallback(async () => {
    try {
      const params = {};
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (projectFilter) params.projectId = projectFilter;
      const [docsRes, projRes] = await Promise.all([
        api.get(`/workspaces/${workspaceId}/documents`, { params }),
        api.get(`/workspaces/${workspaceId}/projects`),
      ]);
      setDocs(docsRes.data.data.documents || []);
      setProjects(projRes.data.data.projects || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, debouncedSearch, projectFilter, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleNewDoc = async () => {
    try {
      const { data } = await api.post(`/workspaces/${workspaceId}/documents`, {
        title: 'Untitled Document',
        project: projectFilter || null,
      });
      navigate(`/workspaces/${workspaceId}/documents/${data.data.document._id}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async (e, docId) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm('Delete this document permanently?')) return;
    try {
      await api.delete(`/documents/${docId}`);
      toast.success('Document deleted.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Documents"
      subtitle="Real-time collaborative specs, RFCs, and meeting notes powered by Yjs CRDTs."
      actions={
        canCreate && (
          <Button size="sm" onClick={handleNewDoc}>
            <Plus className="w-4 h-4" /> New document
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="input-field pl-9"
              placeholder="Search documents by title, content, or tag…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="input-field sm:w-52"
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
        ) : docs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No documents yet"
            description="Create a collaborative document to co-author specs with live cursors and version history."
            action={
              canCreate && (
                <Button size="sm" onClick={handleNewDoc}>
                  <Plus className="w-4 h-4" /> Create document
                </Button>
              )
            }
          />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {docs.map((doc) => (
              <Link
                key={doc._id}
                to={`/workspaces/${workspaceId}/documents/${doc._id}`}
                className="surface-card p-5 hover:border-line-strong transition-colors flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-8 h-8 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-ink-muted"
                        title={doc.visibility === 'restricted' ? 'Restricted' : 'Workspace-visible'}
                      >
                        {doc.visibility === 'restricted' ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Globe className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-subtle text-ink-secondary">
                        v{doc.version}
                      </span>
                      {['owner', 'admin'].includes(wsRole) && (
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, doc._id)}
                          className="p-1 rounded text-ink-muted hover:text-rose-600 opacity-0 group-hover:opacity-100 transition-opacity"
                          aria-label="Delete document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ink line-clamp-1">{doc.title}</h3>
                    <p className="text-xs text-ink-muted mt-1 line-clamp-2 leading-relaxed">
                      {doc.excerpt || 'Empty document — click to start writing.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-line text-[11px] text-ink-muted">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar user={doc.lastEditedBy} size="xs" />
                    <span className="truncate">{doc.lastEditedBy?.name}</span>
                  </div>
                  <span className="shrink-0">{timeAgo(doc.updatedAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
