import { useState } from 'react';
import { Copy, Check, Globe, Lock } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button, Modal } from '../ui';

export function ShareDocModal({ open, onClose, document: doc, workspaceMembers = [], onUpdated }) {
  const toast = useToast();
  const [visibility, setVisibility] = useState(doc?.visibility || 'workspace');
  const [workspacePermission, setWorkspacePermission] = useState(doc?.workspacePermission || 'edit');
  const [isShareLinkEnabled, setIsShareLinkEnabled] = useState(Boolean(doc?.isShareLinkEnabled));
  const [shareLinkPermission, setShareLinkPermission] = useState(doc?.shareLinkPermission || 'view');
  const [permissions, setPermissions] = useState(
    (doc?.permissions || []).map((p) => ({
      user: typeof p.user === 'object' ? p.user._id : p.user,
      permission: p.permission,
    }))
  );
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = doc?.shareToken ? `${window.location.origin}/shared/${doc.shareToken}` : '';

  const setUserPerm = (userId, perm) => {
    setPermissions((prev) => {
      const filtered = prev.filter((p) => String(p.user) !== String(userId));
      if (perm === 'default') return filtered;
      return [...filtered, { user: userId, permission: perm }];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data } = await api.patch(`/documents/${doc._id}/permissions`, {
        visibility,
        workspacePermission,
        isShareLinkEnabled,
        shareLinkPermission,
        permissions,
      });
      toast.success('Sharing settings updated.');
      onUpdated?.(data.data.document);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success('Share link copied.');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share & permissions"
      subtitle={`Manage access for "${doc?.title || 'Document'}"`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold text-ink-secondary">Workspace access</span>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setVisibility('workspace')}
              className={`p-3 rounded-lg border text-left transition-colors ${
                visibility === 'workspace'
                  ? 'border-brand bg-brand-soft/60'
                  : 'border-line bg-surface hover:bg-subtle'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Globe className="w-4 h-4 text-brand" /> Everyone in workspace
              </div>
              <p className="text-[11px] text-ink-muted mt-1">
                All workspace members can open this document.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setVisibility('restricted')}
              className={`p-3 rounded-lg border text-left transition-colors ${
                visibility === 'restricted'
                  ? 'border-brand bg-brand-soft/60'
                  : 'border-line bg-surface hover:bg-subtle'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Lock className="w-4 h-4 text-brand" /> Restricted
              </div>
              <p className="text-[11px] text-ink-muted mt-1">
                Only author, admins, and explicitly granted members.
              </p>
            </button>
          </div>
          {visibility === 'workspace' && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-ink-secondary">Default member permission</span>
              <select
                value={workspacePermission}
                onChange={(e) => setWorkspacePermission(e.target.value)}
                className="input-field w-32 py-1 text-xs"
              >
                <option value="edit">Can edit</option>
                <option value="view">Can view</option>
              </select>
            </div>
          )}
        </div>

        {/* Per-member overrides */}
        {workspaceMembers.length > 0 && (
          <div className="space-y-2 border-t border-line pt-4">
            <span className="block text-xs font-semibold text-ink-secondary">
              Individual collaborator permissions
            </span>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {workspaceMembers.map((m) => {
                const u = m.user;
                if (!u) return null;
                const explicit = permissions.find((p) => String(p.user) === String(u._id));
                return (
                  <div
                    key={u._id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-subtle/60"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">{u.name}</p>
                      <p className="text-[11px] text-ink-muted truncate">{m.role}</p>
                    </div>
                    <select
                      value={explicit?.permission || 'default'}
                      onChange={(e) => setUserPerm(u._id, e.target.value)}
                      className="input-field w-28 py-1 text-xs"
                    >
                      <option value="default">Default</option>
                      <option value="edit">Can edit</option>
                      <option value="view">Can view</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Public share link */}
        <div className="space-y-2.5 border-t border-line pt-4">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs font-semibold text-ink">Enable public read-only link</span>
            <input
              type="checkbox"
              checked={isShareLinkEnabled}
              onChange={(e) => setIsShareLinkEnabled(e.target.checked)}
              className="accent-teal-600 w-4 h-4"
            />
          </label>
          {isShareLinkEnabled && shareUrl && (
            <div className="flex items-center gap-2">
              <input readOnly value={shareUrl} className="input-field text-xs font-mono" />
              <Button variant="secondary" size="sm" onClick={copyLink}>
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button loading={saving} onClick={handleSave}>
            Save sharing settings
          </Button>
        </div>
      </div>
    </Modal>
  );
}
