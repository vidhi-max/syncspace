import { useState } from 'react';
import { Upload, Link as LinkIcon } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button, Input, Modal, Textarea } from '../ui';

export function UploadResourceModal({ open, onClose, workspaceId, projects = [], defaultProject = '', onAdded }) {
  const toast = useToast();
  const [mode, setMode] = useState('file');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [project, setProject] = useState(defaultProject);
  const [tags, setTags] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setTitle('');
    setDescription('');
    setUrl('');
    setTags('');
    setFile(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let data;
      if (mode === 'file') {
        if (!file) {
          toast.error('Please select a file to upload.');
          setLoading(false);
          return;
        }
        const formData = new FormData();
        formData.append('file', file);
        formData.append('title', title.trim() || file.name);
        formData.append('description', description.trim());
        if (project) formData.append('project', project);
        if (tags.trim()) formData.append('tags', tags.trim());

        const res = await api.post(`/workspaces/${workspaceId}/resources/upload`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        data = res.data;
      } else {
        const res = await api.post(`/workspaces/${workspaceId}/resources/link`, {
          title: title.trim(),
          url: url.trim(),
          description: description.trim(),
          project: project || null,
          tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        });
        data = res.data;
      }

      toast.success(mode === 'file' ? 'File uploaded.' : 'Link shared.');
      reset();
      onAdded?.(data.data.resource);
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
      title="Share a resource"
      subtitle="Upload files securely (max 10 MB) or share technical links with your team."
    >
      <div className="flex gap-1 p-1 rounded-lg bg-subtle border border-line mb-4">
        <button
          type="button"
          onClick={() => setMode('file')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            mode === 'file' ? 'bg-surface text-ink shadow-soft' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          Upload file
        </button>
        <button
          type="button"
          onClick={() => setMode('link')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            mode === 'link' ? 'bg-surface text-ink shadow-soft' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <LinkIcon className="w-3.5 h-3.5" />
          Share link
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'file' ? (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink-secondary">Select file</label>
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setFile(f);
                if (f && !title) setTitle(f.name);
              }}
              className="block w-full text-xs text-ink-secondary file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-soft file:text-brand hover:file:opacity-90 cursor-pointer"
            />
            <p className="text-[11px] text-ink-muted">
              PDF, images, Office docs, TXT, Markdown, CSV, JSON, or ZIP up to 10 MB.
            </p>
          </div>
        ) : (
          <Input
            label="URL"
            type="url"
            placeholder="https://docs.example.com/architecture"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
        )}

        <Input
          label="Title"
          placeholder={mode === 'file' ? 'Architecture diagram v2' : 'API Reference'}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required={mode === 'link'}
        />

        <Textarea
          label="Description (optional)"
          placeholder="Add helpful context for teammates…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink-secondary">Project (optional)</label>
            <select value={project} onChange={(e) => setProject(e.target.value)} className="input-field">
              <option value="">Workspace-wide</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.key ? `[${p.key}] ` : ''}{p.name}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Tags"
            placeholder="spec, pdf, api"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            {mode === 'file' ? 'Upload file' : 'Share link'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
