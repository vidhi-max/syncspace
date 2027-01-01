import { useState } from 'react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button, Input, Modal } from '../ui';

export function InviteMemberModal({ open, onClose, workspaceId, userRole, onInvited }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await api.post(`/workspaces/${workspaceId}/invitations`, {
        email: email.trim(),
        role,
      });
      toast.success(`Invitation sent to ${email.trim()}.`);
      setEmail('');
      setRole('member');
      onInvited?.();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite a teammate"
      subtitle="They will receive an invitation inside SyncSpace and can accept or decline."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email address"
          type="email"
          placeholder="colleague@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
        <div className="space-y-1.5">
          <label htmlFor="invite-role" className="block text-xs font-semibold text-ink-secondary">
            Workspace role
          </label>
          <select
            id="invite-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="input-field"
          >
            <option value="member">Member — Create & edit projects, docs, chat, and files</option>
            <option value="viewer">Viewer — Read-only access to projects and documents</option>
            {userRole === 'owner' && (
              <option value="admin">Admin — Manage members, projects, and settings</option>
            )}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Send invitation
          </Button>
        </div>
      </form>
    </Modal>
  );
}
