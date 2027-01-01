import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Hash,
  Lock,
  Plus,
  Send,
  Paperclip,
  Download,
  Edit3,
  Trash2,
  Check,
  CheckCheck,
  X,
  Search,
  ExternalLink,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Button, Input, Modal } from '../components/ui';
import { cn, formatFileSize, timeAgo } from '../utils/format';

export default function TeamChatPage() {
  const { workspaceId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { socket, onlineUserIds } = useSocket();
  const toast = useToast();

  const [channels, setChannels] = useState([]);
  const [members, setMembers] = useState([]);
  const [activeChannelId, setActiveChannelId] = useState(searchParams.get('channel') || '');
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [searchText, setSearchText] = useState('');
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelDesc, setNewChannelDesc] = useState('');
  const [newChannelPrivate, setNewChannelPrivate] = useState(false);

  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);

  const activeChannel = channels.find((c) => c._id === activeChannelId) || null;

  const getChannelTitle = (ch) => {
    if (!ch) return '';
    if (ch.type === 'channel') return ch.name;
    const other = (ch.members || []).find((m) => String(m._id) !== String(user?._id));
    return other?.name || 'Direct Message';
  };

  const getDirectOtherUser = (ch) =>
    (ch?.members || []).find((m) => String(m._id) !== String(user?._id)) || null;

  const loadChannels = useCallback(async () => {
    try {
      const [chRes, memRes] = await Promise.all([
        api.get(`/workspaces/${workspaceId}/channels`),
        api.get(`/workspaces/${workspaceId}/members`),
      ]);
      const list = chRes.data.data.channels || [];
      setChannels(list);
      setMembers(memRes.data.data.members || []);
      if (!activeChannelId && list.length > 0) {
        setActiveChannelId(list[0]._id);
      }
      socket?.emit('presence:request', workspaceId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, [workspaceId, activeChannelId, toast, socket]);

  useEffect(() => {
    loadChannels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  const loadMessages = useCallback(
    async (channelId, query = '') => {
      if (!channelId) return;
      setLoadingMsgs(true);
      try {
        const params = query.trim() ? { search: query.trim() } : {};
        const { data } = await api.get(`/channels/${channelId}/messages`, { params });
        setMessages(data.data.messages || []);
        await api.post(`/channels/${channelId}/read`).catch(() => {});
        setChannels((prev) =>
          prev.map((c) => (c._id === channelId ? { ...c, unreadCount: 0 } : c))
        );
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoadingMsgs(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (!activeChannelId) return undefined;
    setSearchParams({ channel: activeChannelId }, { replace: true });
    loadMessages(activeChannelId, searchText);

    if (socket) {
      socket.emit('channel:join', activeChannelId);
    }
    return () => {
      if (socket) {
        socket.emit('channel:leave', activeChannelId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChannelId, socket]);

  useEffect(() => {
    if (!socket) return undefined;

    const onNewMessage = (msg) => {
      if (msg.channel === activeChannelId) {
        setMessages((prev) =>
          prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]
        );
        if (String(msg.sender?._id) !== String(user?._id)) {
          api.post(`/channels/${activeChannelId}/read`).catch(() => {});
        }
      } else {
        setChannels((prev) =>
          prev.map((c) =>
            c._id === msg.channel
              ? { ...c, unreadCount: (c.unreadCount || 0) + 1 }
              : c
          )
        );
      }
    };

    const onUpdated = (msg) => {
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? msg : m)));
    };

    const onDeleted = ({ messageId }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === messageId ? { ...m, isDeleted: true, content: '', attachments: [] } : m
        )
      );
    };

    const onTyping = ({ channelId, userId, name, isTyping }) => {
      if (channelId !== activeChannelId || userId === user?._id) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (isTyping) next[userId] = name;
        else delete next[userId];
        return next;
      });
    };

    const onRead = ({ channelId, userId }) => {
      if (channelId !== activeChannelId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.readBy?.includes(userId)
            ? m
            : { ...m, readBy: [...(m.readBy || []), userId] }
        )
      );
    };

    const onChannelCreated = (ch) => {
      if (ch.workspace === workspaceId) {
        setChannels((prev) => (prev.some((c) => c._id === ch._id) ? prev : [...prev, ch]));
      }
    };

    socket.on('message:new', onNewMessage);
    socket.on('message:updated', onUpdated);
    socket.on('message:deleted', onDeleted);
    socket.on('typing:update', onTyping);
    socket.on('message:read', onRead);
    socket.on('channel:created', onChannelCreated);

    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('message:updated', onUpdated);
      socket.off('message:deleted', onDeleted);
      socket.off('typing:update', onTyping);
      socket.off('message:read', onRead);
      socket.off('channel:created', onChannelCreated);
    };
  }, [socket, activeChannelId, user?._id, workspaceId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleTyping = (value) => {
    setDraft(value);
    if (!socket || !activeChannelId) return;
    socket.emit('typing:start', { channelId: activeChannelId });
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', { channelId: activeChannelId });
    }, 1400);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if ((!draft.trim() && !file) || !activeChannelId) return;
    setSending(true);
    try {
      const formData = new FormData();
      if (draft.trim()) formData.append('content', draft.trim());
      if (file) formData.append('file', file);

      const { data } = await api.post(`/channels/${activeChannelId}/messages`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMessages((prev) =>
        prev.some((m) => m._id === data.data.message._id) ? prev : [...prev, data.data.message]
      );
      setDraft('');
      setFile(null);
      if (socket) socket.emit('typing:stop', { channelId: activeChannelId });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (messageId) => {
    if (!editText.trim()) return;
    try {
      const { data } = await api.patch(`/messages/${messageId}`, { content: editText.trim() });
      setMessages((prev) => prev.map((m) => (m._id === messageId ? data.data.message : m)));
      setEditingId(null);
      setEditText('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDeleteMsg = async (messageId) => {
    if (!window.confirm('Delete this message?')) return;
    try {
      await api.delete(`/messages/${messageId}`);
      setMessages((prev) =>
        prev.map((m) =>
          m._id === messageId ? { ...m, isDeleted: true, content: '', attachments: [] } : m
        )
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleCreateChannel = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/workspaces/${workspaceId}/channels`, {
        name: newChannelName.trim(),
        description: newChannelDesc.trim(),
        isPrivate: newChannelPrivate,
      });
      const ch = data.data.channel;
      setChannels((prev) => (prev.some((c) => c._id === ch._id) ? prev : [...prev, ch]));
      setActiveChannelId(ch._id);
      setChannelModalOpen(false);
      setNewChannelName('');
      setNewChannelDesc('');
      setNewChannelPrivate(false);
      toast.success(`Created #${ch.name}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleStartDM = async (targetUserId) => {
    try {
      const { data } = await api.post(`/workspaces/${workspaceId}/direct`, { targetUserId });
      const ch = data.data.channel;
      setChannels((prev) => (prev.some((c) => c._id === ch._id) ? prev : [...prev, ch]));
      setActiveChannelId(ch._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDownloadAttachment = async (att) => {
    if (!att.resourceId) return;
    try {
      const response = await api.get(`/resources/${att.resourceId}/download`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = att.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const groupChannels = channels.filter((c) => c.type === 'channel');
  const dmChannels = channels.filter((c) => c.type === 'direct');
  const otherMembers = members.filter((m) => m.user && String(m.user._id) !== String(user?._id));
  const typingNames = Object.values(typingUsers);

  return (
    <AppShell
      title="Team Chat"
      subtitle="Real-time channels, direct messages, presence, and file sharing."
    >
      <div className="surface-card overflow-hidden grid lg:grid-cols-12 h-[calc(100vh-148px)] min-h-[540px]">
        {/* Channels Sidebar */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-line bg-subtle/40 flex flex-col overflow-hidden max-h-52 lg:max-h-none">
          <div className="p-3 border-b border-line flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Channels
            </span>
            <button
              type="button"
              onClick={() => setChannelModalOpen(true)}
              className="p-1 rounded hover:bg-hover text-ink-secondary hover:text-brand"
              title="New channel"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-4">
            <div className="space-y-0.5">
              {groupChannels.map((ch) => (
                <button
                  key={ch._id}
                  type="button"
                  onClick={() => setActiveChannelId(ch._id)}
                  className={cn(
                    'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-sm transition-colors text-left',
                    activeChannelId === ch._id
                      ? 'bg-brand-soft text-brand font-semibold'
                      : 'text-ink-secondary hover:bg-hover hover:text-ink'
                  )}
                >
                  {ch.isPrivate ? (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Hash className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate flex-1">{ch.name}</span>
                  {ch.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-brand text-brand-ink text-[10px] font-bold">
                      {ch.unreadCount}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div>
              <p className="px-2.5 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Direct messages
              </p>
              <div className="space-y-0.5">
                {dmChannels.map((ch) => {
                  const other = getDirectOtherUser(ch);
                  const online = onlineUserIds.has(String(other?._id)) || other?.isOnline;
                  return (
                    <button
                      key={ch._id}
                      type="button"
                      onClick={() => setActiveChannelId(ch._id)}
                      className={cn(
                        'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left',
                        activeChannelId === ch._id
                          ? 'bg-brand-soft text-brand font-semibold'
                          : 'text-ink-secondary hover:bg-hover hover:text-ink'
                      )}
                    >
                      <Avatar user={other} size="xs" online={online} />
                      <span className="truncate flex-1">{other?.name || 'DM'}</span>
                      {ch.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-brand text-brand-ink text-[10px] font-bold">
                          {ch.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="px-2.5 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Teammates
              </p>
              <div className="space-y-0.5">
                {otherMembers.map((m) => {
                  const u = m.user;
                  const online = onlineUserIds.has(String(u._id)) || u.isOnline;
                  return (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() => handleStartDM(u._id)}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-ink-secondary hover:bg-hover hover:text-ink transition-colors text-left"
                    >
                      <Avatar user={u} size="xs" online={online} />
                      <span className="truncate flex-1">{u.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        {/* Active Conversation */}
        <section className="lg:col-span-9 flex flex-col min-w-0 overflow-hidden bg-surface">
          {/* Header */}
          <div className="h-14 px-5 border-b border-line flex items-center justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink flex items-center gap-1.5 truncate">
                {activeChannel?.type === 'channel' && <Hash className="w-4 h-4 text-brand" />}
                {getChannelTitle(activeChannel) || 'Select a channel'}
              </h2>
              {activeChannel?.description && (
                <p className="text-[11px] text-ink-muted truncate">{activeChannel.description}</p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadMessages(activeChannelId, searchText);
              }}
              className="relative w-44 sm:w-56 shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search messages…"
                className="input-field pl-8 py-1.5 text-xs"
              />
            </form>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {loadingMsgs ? (
              <p className="text-center text-xs text-ink-muted py-10">Loading messages…</p>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <p className="text-sm font-semibold text-ink">
                  Start the conversation in {activeChannel?.type === 'channel' ? `#${activeChannel.name}` : 'this chat'}
                </p>
                <p className="text-xs text-ink-muted mt-1">Messages deliver in real time to everyone in the room.</p>
              </div>
            ) : (
              messages.map((msg) => {
                const mine = String(msg.sender?._id) === String(user?._id);
                const readCount = (msg.readBy || []).length;
                return (
                  <div key={msg._id} className="group flex items-start gap-3">
                    <Avatar user={msg.sender} size="sm" className="mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-ink">{msg.sender?.name}</span>
                        <span className="text-[11px] text-ink-muted">{timeAgo(msg.createdAt)}</span>
                        {msg.editedAt && !msg.isDeleted && (
                          <span className="text-[10px] text-ink-muted">(edited)</span>
                        )}
                        {mine && !msg.isDeleted && (
                          <span
                            className="inline-flex items-center text-ink-muted"
                            title={readCount > 1 ? 'Read' : 'Sent'}
                          >
                            {readCount > 1 ? (
                              <CheckCheck className="w-3.5 h-3.5 text-brand" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                          </span>
                        )}
                      </div>

                      {msg.isDeleted ? (
                        <p className="text-xs italic text-ink-muted mt-0.5">This message was deleted.</p>
                      ) : editingId === msg._id ? (
                        <div className="mt-1.5 flex items-center gap-2 max-w-lg">
                          <input
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="input-field py-1.5 text-xs flex-1"
                            autoFocus
                          />
                          <Button size="sm" onClick={() => handleSaveEdit(msg._id)}>
                            Save
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <>
                          {msg.content && (
                            <p className="text-sm text-ink-secondary whitespace-pre-wrap break-words mt-0.5 leading-relaxed">
                              {msg.content}
                            </p>
                          )}
                          {msg.sharedLink?.url && (
                            <a
                              href={msg.sharedLink.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 mt-1.5 text-xs font-medium text-brand hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              {msg.sharedLink.title || msg.sharedLink.url}
                            </a>
                          )}
                          {(msg.attachments || []).map((att, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleDownloadAttachment(att)}
                              className="mt-1.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-subtle border border-line hover:border-brand text-xs text-ink transition-colors"
                            >
                              <Paperclip className="w-3.5 h-3.5 text-brand" />
                              <span className="font-medium truncate max-w-[200px]">
                                {att.originalName}
                              </span>
                              <span className="text-ink-muted">{formatFileSize(att.size)}</span>
                              <Download className="w-3.5 h-3.5 text-ink-muted" />
                            </button>
                          ))}
                        </>
                      )}
                    </div>

                    {mine && !msg.isDeleted && editingId !== msg._id && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg._id);
                            setEditText(msg.content);
                          }}
                          className="p-1 rounded hover:bg-subtle text-ink-muted hover:text-ink"
                          aria-label="Edit message"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMsg(msg._id)}
                          className="p-1 rounded hover:bg-subtle text-ink-muted hover:text-rose-600"
                          aria-label="Delete message"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Typing indicator */}
          {typingNames.length > 0 && (
            <div className="px-5 py-1 text-[11px] text-brand font-medium">
              {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing…
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSend} className="p-3 border-t border-line bg-subtle/30 shrink-0 space-y-2">
            {file && (
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-brand-soft text-brand text-xs font-medium">
                <Paperclip className="w-3.5 h-3.5" />
                <span className="truncate max-w-xs">{file.name}</span>
                <button type="button" onClick={() => setFile(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={() => fileInputRef.current?.click()}
                title="Attach file"
              >
                <Paperclip className="w-4 h-4" />
              </Button>
              <input
                value={draft}
                onChange={(e) => handleTyping(e.target.value)}
                placeholder={
                  activeChannel
                    ? `Message ${activeChannel.type === 'channel' ? `#${activeChannel.name}` : getChannelTitle(activeChannel)}…`
                    : 'Select a channel…'
                }
                disabled={!activeChannel}
                className="input-field flex-1"
              />
              <Button
                type="submit"
                loading={sending}
                disabled={!activeChannel || (!draft.trim() && !file)}
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
          </form>
        </section>
      </div>

      <Modal
        open={channelModalOpen}
        onClose={() => setChannelModalOpen(false)}
        title="Create a channel"
        subtitle="Channels keep conversations organized by team, project, or topic."
      >
        <form onSubmit={handleCreateChannel} className="space-y-4">
          <Input
            label="Channel name"
            placeholder="e.g. product-launch"
            value={newChannelName}
            onChange={(e) => setNewChannelName(e.target.value)}
            required
          />
          <Input
            label="Description (optional)"
            placeholder="What is this channel for?"
            value={newChannelDesc}
            onChange={(e) => setNewChannelDesc(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={newChannelPrivate}
              onChange={(e) => setNewChannelPrivate(e.target.checked)}
              className="accent-teal-600 w-4 h-4"
            />
            <span>Make channel private</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setChannelModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create channel</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
