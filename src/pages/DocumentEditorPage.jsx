import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import LinkExt from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Collaboration from '@tiptap/extension-collaboration';
import * as Y from 'yjs';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  FileCode,
  Link as LinkIcon,
  Undo2,
  Redo2,
  History,
  Share2,
  Save,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Eye,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Badge, Button, Skeleton } from '../components/ui';
import { VersionHistoryDrawer } from '../components/editor/VersionHistoryDrawer';
import { ShareDocModal } from '../components/editor/ShareDocModal';
import { cn, timeAgo } from '../utils/format';

function ToolbarButton({ active, onClick, title, children, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={cn(
        'p-1.5 rounded-md transition-colors disabled:opacity-40',
        active
          ? 'bg-brand-soft text-brand'
          : 'text-ink-secondary hover:bg-subtle hover:text-ink'
      )}
    >
      {children}
    </button>
  );
}

function CollaborativeTiptapSurface({
  docId,
  initialDoc,
  access,
  socket,
  onMetaChange,
  onSaveStatus,
  onCollaboratorsChange,
  editorRef,
}) {
  const canEdit = ['edit', 'manage'].includes(access);
  const hydratedRef = useRef(false);
  const titleRef = useRef(initialDoc?.title || '');

  // One isolated Y.Doc instance per opened document
  const ydoc = useMemo(() => new Y.Doc(), [docId]);

  const editor = useEditor(
    {
      editable: canEdit,
      extensions: [
        StarterKit.configure({
          history: false, // Yjs handles collaborative undo/redo
          heading: { levels: [1, 2, 3] },
        }),
        Underline,
        Highlight,
        TaskList,
        TaskItem.configure({ nested: true }),
        LinkExt.configure({
          openOnClick: false,
          HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
        }),
        Placeholder.configure({
          placeholder: 'Start writing your technical spec, RFC, or meeting notes…',
        }),
        Collaboration.configure({ document: ydoc }),
      ],
      editorProps: {
        attributes: {
          class: 'focus:outline-none',
        },
      },
    },
    [ydoc, canEdit]
  );

  useEffect(() => {
    if (editorRef) editorRef.current = editor;
  }, [editor, editorRef]);

  useEffect(() => {
    titleRef.current = initialDoc?.title || 'Untitled Document';
  }, [initialDoc?.title]);

  // Wire Yjs CRDT synchronization with Socket.IO
  useEffect(() => {
    if (!socket || !editor) return undefined;

    const handleLocalUpdate = (update, origin) => {
      if (origin === 'remote' || origin === 'hydrate' || !canEdit) return;
      onSaveStatus('saving');
      socket.emit('doc:update', {
        docId,
        update: Array.from(update),
        html: editor.getHTML(),
        title: titleRef.current,
      });
    };

    const handleDocSync = ({ update, content, title, version }) => {
      if (update && update.length > 0) {
        Y.applyUpdate(ydoc, new Uint8Array(update), 'remote');
      }
      // If Y.Doc has no content yet but MongoDB holds seeded/legacy HTML, hydrate once
      const xmlFrag = ydoc.getXmlFragment('default');
      if (xmlFrag.length === 0 && content && content !== '<p></p>' && !hydratedRef.current) {
        hydratedRef.current = true;
        ydoc.transact(() => {
          editor.commands.setContent(content, false);
        }, canEdit ? 'local' : 'hydrate');
        if (canEdit) {
          const seedUpdate = Y.encodeStateAsUpdate(ydoc);
          socket.emit('doc:update', {
            docId,
            update: Array.from(seedUpdate),
            html: editor.getHTML(),
            title: title || titleRef.current,
          });
        }
      } else {
        hydratedRef.current = true;
      }

      if (title || version) {
        onMetaChange?.({ title, version });
      }
      onSaveStatus('saved');
    };

    const handleRemoteUpdate = ({ update }) => {
      if (!update || !update.length) return;
      Y.applyUpdate(ydoc, new Uint8Array(update), 'remote');
    };

    const handleCollaborators = ({ collaborators }) => {
      onCollaboratorsChange?.(collaborators || []);
    };

    const handleSaved = ({ savedAt }) => {
      onSaveStatus('saved', savedAt);
    };

    const handleMetaUpdated = ({ title, version }) => {
      onMetaChange?.({ title, version });
    };

    const handleRestored = ({ title, content, version, stateUpdate }) => {
      if (stateUpdate && stateUpdate.length > 0) {
        // Recreate content safely inside editor
        editor.commands.setContent(content || '<p></p>', false);
      }
      onMetaChange?.({ title, version });
      onSaveStatus('saved');
    };

    ydoc.on('update', handleLocalUpdate);
    socket.on('doc:sync', handleDocSync);
    socket.on('doc:update', handleRemoteUpdate);
    socket.on('doc:collaborators', handleCollaborators);
    socket.on('doc:saved', handleSaved);
    socket.on('doc:meta_updated', handleMetaUpdated);
    socket.on('doc:restored', handleRestored);

    const stateVector = Y.encodeStateVector(ydoc);
    socket.emit('doc:join', {
      docId,
      stateVector: Array.from(stateVector),
    });

    return () => {
      ydoc.off('update', handleLocalUpdate);
      socket.off('doc:sync', handleDocSync);
      socket.off('doc:update', handleRemoteUpdate);
      socket.off('doc:collaborators', handleCollaborators);
      socket.off('doc:saved', handleSaved);
      socket.off('doc:meta_updated', handleMetaUpdated);
      socket.off('doc:restored', handleRestored);
      socket.emit('doc:leave', { docId });
    };
  }, [socket, editor, ydoc, docId, canEdit, onMetaChange, onSaveStatus, onCollaboratorsChange]);

  // Fallback initial load if Socket.IO isn't connected yet
  useEffect(() => {
    if (!socket && editor && initialDoc?.content && !hydratedRef.current) {
      hydratedRef.current = true;
      editor.commands.setContent(initialDoc.content, false);
    }
  }, [socket, editor, initialDoc?.content]);

  useEffect(() => () => {
    ydoc.destroy();
  }, [ydoc]);

  const setLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href || '';
    const url = window.prompt('Enter URL', prev);
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  if (!editor) {
    return <Skeleton className="h-[520px] rounded-xl" />;
  }

  return (
    <div className="surface-card overflow-hidden">
      {/* Formatting toolbar */}
      {canEdit ? (
        <div className="px-3 py-2 border-b border-line bg-subtle/50 flex flex-wrap items-center gap-0.5 sticky top-14 z-20 backdrop-blur">
          <ToolbarButton
            title="Undo"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
          >
            <Undo2 className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Redo"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
          >
            <Redo2 className="w-4 h-4" />
          </ToolbarButton>
          <span className="w-px h-5 bg-line mx-1.5" />
          <ToolbarButton
            title="Heading 1"
            active={editor.isActive('heading', { level: 1 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          >
            <Heading1 className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Heading 2"
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Heading 3"
            active={editor.isActive('heading', { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 className="w-4 h-4" />
          </ToolbarButton>
          <span className="w-px h-5 bg-line mx-1.5" />
          <ToolbarButton
            title="Bold"
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Italic"
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Underline"
            active={editor.isActive('underline')}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Strikethrough"
            active={editor.isActive('strike')}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Highlight"
            active={editor.isActive('highlight')}
            onClick={() => editor.chain().focus().toggleHighlight().run()}
          >
            <Highlighter className="w-4 h-4" />
          </ToolbarButton>
          <span className="w-px h-5 bg-line mx-1.5" />
          <ToolbarButton
            title="Bullet list"
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Numbered list"
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Task list"
            active={editor.isActive('taskList')}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
          >
            <CheckSquare className="w-4 h-4" />
          </ToolbarButton>
          <span className="w-px h-5 bg-line mx-1.5" />
          <ToolbarButton
            title="Blockquote"
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Inline code"
            active={editor.isActive('code')}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Code block"
            active={editor.isActive('codeBlock')}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          >
            <FileCode className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton
            title="Link"
            active={editor.isActive('link')}
            onClick={setLink}
          >
            <LinkIcon className="w-4 h-4" />
          </ToolbarButton>
        </div>
      ) : (
        <div className="px-4 py-2 border-b border-line bg-subtle/60 flex items-center gap-2 text-xs text-ink-secondary">
          <Eye className="w-3.5 h-3.5 text-brand" />
          You have view-only access to this document.
        </div>
      )}

      {/* Editor surface */}
      <div className="syncspace-editor px-6 sm:px-10 py-8 max-w-4xl mx-auto">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

export default function DocumentEditorPage() {
  const { workspaceId, docId } = useParams();
  const { socket } = useSocket();
  const { user } = useAuth();
  const toast = useToast();

  const [doc, setDoc] = useState(null);
  const [title, setTitle] = useState('');
  const [access, setAccess] = useState('view');
  const [members, setMembers] = useState([]);
  const [collaborators, setCollaborators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState('saved');
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const editorRef = useRef(null);

  const loadDoc = useCallback(async () => {
    try {
      const [docRes, memRes] = await Promise.all([
        api.get(`/documents/${docId}`),
        api.get(`/workspaces/${workspaceId}/members`),
      ]);
      const d = docRes.data.data.document;
      setDoc(d);
      setTitle(d.title);
      setAccess(docRes.data.data.access);
      setLastSavedAt(d.lastSavedAt || d.updatedAt);
      setMembers(memRes.data.data.members || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [docId, workspaceId, toast]);

  useEffect(() => {
    setLoading(true);
    loadDoc();
  }, [loadDoc]);

  const canEdit = ['edit', 'manage'].includes(access);
  const canManage = access === 'manage';

  const handleMetaChange = useCallback((meta) => {
    if (meta.title !== undefined) setTitle(meta.title);
    if (meta.version !== undefined) {
      setDoc((prev) => (prev ? { ...prev, version: meta.version } : prev));
    }
  }, []);

  const handleSaveStatus = useCallback((status, savedAt) => {
    setSaveState(status);
    if (savedAt) setLastSavedAt(savedAt);
  }, []);

  const handleTitleChange = (e) => {
    const next = e.target.value;
    setTitle(next);
    if (socket && canEdit) {
      setSaveState('saving');
      socket.emit('doc:title', { docId, title: next });
    }
  };

  const handleManualSave = async (summary) => {
    if (!canEdit) return;
    setSaveState('saving');
    try {
      const html = editorRef.current?.getHTML() || doc?.content || '<p></p>';
      const { data } = await api.patch(`/documents/${docId}`, {
        title: title.trim() || 'Untitled Document',
        content: html,
        createSnapshot: Boolean(summary),
        snapshotSummary: summary || undefined,
      });
      setDoc(data.data.document);
      setLastSavedAt(data.data.document.lastSavedAt);
      setSaveState('saved');
      toast.success(summary ? 'Snapshot saved.' : 'Document saved.');
    } catch (err) {
      setSaveState('error');
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <AppShell
      title={doc?.title || 'Document Editor'}
      subtitle={doc?.project?.name ? `${doc.project.name} · v${doc.version}` : doc ? `Version v${doc.version}` : ''}
      actions={
        <div className="flex items-center gap-2">
          {/* Active collaborators */}
          {collaborators.length > 0 && (
            <div className="hidden md:flex items-center -space-x-1.5 mr-1">
              {collaborators.slice(0, 5).map((c) => (
                <span
                  key={c.userId}
                  title={`${c.name}${c.userId === user?._id ? ' (you)' : ''} — editing`}
                  className="ring-2 rounded-full"
                  style={{ '--tw-ring-color': c.color || '#0f766e' }}
                >
                  <Avatar name={c.name} src={c.avatarUrl} size="xs" />
                </span>
              ))}
            </div>
          )}

          <Link to={`/workspaces/${workspaceId}/documents`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Docs</span>
            </Button>
          </Link>

          <Button variant="secondary" size="sm" onClick={() => setHistoryOpen(true)}>
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">History</span>
          </Button>

          {canManage && (
            <Button variant="secondary" size="sm" onClick={() => setShareOpen(true)}>
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share</span>
            </Button>
          )}

          {canEdit && (
            <Button size="sm" onClick={() => handleManualSave()}>
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save</span>
            </Button>
          )}
        </div>
      }
    >
      {loading ? (
        <div className="space-y-4 max-w-4xl mx-auto">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-[520px]" />
        </div>
      ) : (
        <div className="max-w-4xl mx-auto space-y-4">
          {/* Document title + sync status bar */}
          <div className="space-y-2">
            <input
              value={title}
              disabled={!canEdit}
              onChange={handleTitleChange}
              placeholder="Untitled Document"
              className="w-full font-display text-2xl sm:text-3xl font-bold bg-transparent text-ink focus:outline-none border-b border-transparent focus:border-brand pb-1 disabled:opacity-90"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <div className="flex items-center gap-3">
                <Badge className="bg-brand-soft text-brand font-mono">v{doc?.version || 1}</Badge>
                <span className="inline-flex items-center gap-1.5">
                  {saveState === 'saving' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" /> Syncing…
                    </>
                  ) : saveState === 'error' ? (
                    <span className="text-rose-600">Sync error — click Save</span>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Saved {lastSavedAt ? timeAgo(lastSavedAt) : 'just now'}
                    </>
                  )}
                </span>
              </div>
              <span>
                {collaborators.length} active collaborator{collaborators.length === 1 ? '' : 's'} · Yjs CRDT sync
              </span>
            </div>
          </div>

          <CollaborativeTiptapSurface
            docId={docId}
            initialDoc={doc}
            access={access}
            socket={socket}
            onMetaChange={handleMetaChange}
            onSaveStatus={handleSaveStatus}
            onCollaboratorsChange={setCollaborators}
            editorRef={editorRef}
          />
        </div>
      )}

      <VersionHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        docId={docId}
        canEdit={canEdit}
        onSaveSnapshot={handleManualSave}
        onRestored={(updatedDoc) => {
          setDoc(updatedDoc);
          setTitle(updatedDoc.title);
          if (editorRef.current) {
            editorRef.current.commands.setContent(updatedDoc.content || '<p></p>', false);
          }
        }}
      />

      {shareOpen && doc && (
        <ShareDocModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          document={doc}
          workspaceMembers={members}
          onUpdated={(updated) => setDoc((prev) => ({ ...prev, ...updated }))}
        />
      )}
    </AppShell>
  );
}
