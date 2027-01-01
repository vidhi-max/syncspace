import { useState } from 'react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button, Input, Modal, Textarea } from '../ui';

export function CreateProjectModal({ open, onClose, workspaceId, members = [], onCreated }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('active');
  const [priority, setPriority] = useState('medium');
  const [deadline, setDeadline] = useState('');
  const [tags, setTags] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [loading, setLoading] = useState(false);

  const toggleMember = (userId) => {
    setSelectedMembers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const { data } = await api.post(`/workspaces/${workspaceId}/projects`, {
        name: name.trim(),
        key: key.trim() || undefined,
        description: description.trim(),
        status,
        priority,
        deadline: deadline || null,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        members: selectedMembers,
      });
      toast.success(`Project "${data.data.project.name}" created.`);
      setName('');
      setKey('');
      setDescription('');
      setDeadline('');
      setTags('');
      setSelectedMembers([]);
      onCreated?.(data.data.project);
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
      title="New project"
      subtitle="Track milestones, assign teammates, and organize linked docs and files."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <Input
              label="Project name"
              placeholder="e.g. API Gateway v3"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
            />
          </div>
          <Input
            label="Key"
            placeholder="APIG"
            maxLength={10}
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase())}
          />
        </div>

        <Textarea
          label="Description"
          placeholder="Scope, goals, and key deliverables…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink-secondary">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-field">
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink-secondary">Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="input-field">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <Input
            label="Deadline"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>

        <Input
          label="Tags (comma-separated)"
          placeholder="backend, realtime, launch"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
        />

        {members.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink-secondary">Assign members</span>
            <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto p-2 rounded-lg bg-subtle border border-line">
              {members.map((m) => {
                const u = m.user;
                if (!u) return null;
                const active = selectedMembers.includes(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => toggleMember(u._id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-brand-soft text-brand border-brand'
                        : 'bg-surface text-ink-secondary border-line hover:text-ink'
                    }`}
                  >
                    {u.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Create project
          </Button>
        </div>
      </form>
    </Modal>
  );
}
