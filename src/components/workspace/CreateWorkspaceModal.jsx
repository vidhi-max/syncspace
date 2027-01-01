import { useState } from 'react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button, Input, Modal, Textarea } from '../ui';

const ACCENTS = ['#0f766e', '#0369a1', '#b45309', '#be123c', '#334155', '#15803d'];

export function CreateWorkspaceModal({ open, onClose, onCreated }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState(ACCENTS[0]);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const { data } = await api.post('/workspaces', {
        name: name.trim(),
        description: description.trim(),
        accentColor,
      });
      toast.success(`Workspace "${data.data.workspace.name}" created.`);
      setName('');
      setDescription('');
      onCreated?.(data.data.workspace);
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
      title="Create a workspace"
      subtitle="Organize projects, docs, channels, and teammates under one roof."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Workspace name"
          placeholder="e.g. Platform Engineering"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          maxLength={80}
          autoFocus
        />
        <Textarea
          label="Description (optional)"
          placeholder="What is this team working on?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={400}
        />
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-secondary">Workspace accent</span>
          <div className="flex items-center gap-2.5">
            {ACCENTS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setAccentColor(hex)}
                className={`w-7 h-7 rounded-lg transition-transform ${
                  accentColor === hex ? 'scale-110 ring-2 ring-offset-2 ring-offset-surface ring-ink' : 'hover:scale-105'
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Select color ${hex}`}
              />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Create workspace
          </Button>
        </div>
      </form>
    </Modal>
  );
}
