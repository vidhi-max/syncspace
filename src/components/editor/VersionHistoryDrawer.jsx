import { useEffect, useState } from 'react';
import { History, RotateCcw, X, Camera } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Avatar, Button } from '../ui';
import { timeAgo } from '../../utils/format';

export function VersionHistoryDrawer({
  open,
  onClose,
  docId,
  canEdit,
  onRestored,
  onSaveSnapshot,
}) {
  const toast = useToast();
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [snapshotSummary, setSnapshotSummary] = useState('');
  const [previewVersion, setPreviewVersion] = useState(null);

  const loadVersions = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/documents/${docId}/versions`);
      setVersions(data.data.versions || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && docId) {
      loadVersions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, docId]);

  const handleSnapshot = async (e) => {
    e.preventDefault();
    await onSaveSnapshot(snapshotSummary.trim() || 'Manual milestone snapshot');
    setSnapshotSummary('');
    loadVersions();
  };

  const handleRestore = async (version) => {
    if (!window.confirm(`Restore this document to version v${version.versionNumber}?`)) return;
    setRestoringId(version._id);
    try {
      const { data } = await api.post(`/documents/${docId}/versions/${version._id}/restore`);
      toast.success(`Restored to version v${version.versionNumber}.`);
      onRestored?.(data.data.document);
      loadVersions();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRestoringId(null);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]">
      <div className="flex-1" onClick={onClose} />
      <aside className="w-full max-w-md bg-surface border-l border-line h-full flex flex-col shadow-modal animate-fade-up">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">Version history</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {canEdit && (
          <form onSubmit={handleSnapshot} className="p-4 border-b border-line flex gap-2">
            <input
              className="input-field text-xs flex-1"
              placeholder="Snapshot note (e.g. Ready for review)"
              value={snapshotSummary}
              onChange={(e) => setSnapshotSummary(e.target.value)}
            />
            <Button type="submit" size="sm">
              <Camera className="w-3.5 h-3.5" /> Save
            </Button>
          </form>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-line">
          {loading ? (
            <p className="p-6 text-center text-xs text-ink-muted">Loading versions…</p>
          ) : versions.length === 0 ? (
            <p className="p-6 text-center text-xs text-ink-muted">No versions saved yet.</p>
          ) : (
            versions.map((v) => (
              <div key={v._id} className="p-4 space-y-2 hover:bg-subtle/40 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-brand-soft text-brand">
                        v{v.versionNumber}
                      </span>
                      <span className="text-xs font-semibold text-ink">{v.summary}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-ink-muted">
                      <Avatar user={v.createdBy} size="xs" />
                      <span>{v.createdBy?.name}</span>
                      <span>·</span>
                      <span>{timeAgo(v.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setPreviewVersion(previewVersion?._id === v._id ? null : v)
                    }
                  >
                    {previewVersion?._id === v._id ? 'Hide preview' : 'Preview'}
                  </Button>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={restoringId === v._id}
                      onClick={() => handleRestore(v)}
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </Button>
                  )}
                </div>

                {previewVersion?._id === v._id && (
                  <div
                    className="mt-2 p-3 rounded-lg bg-app border border-line text-xs text-ink-secondary max-h-48 overflow-y-auto prose-sm"
                    dangerouslySetInnerHTML={{ __html: v.content || '<p>Empty snapshot</p>' }}
                  />
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
