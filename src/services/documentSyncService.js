import * as Y from 'yjs';
import { Document } from '../models/Document.js';
import { DocumentVersion } from '../models/DocumentVersion.js';
import { sanitizeHtmlContent, stripHtmlToText } from '../middleware/sanitize.js';

/**
 * Maintains active Yjs CRDT documents in memory so concurrent edits from
 * multiple Socket.IO clients merge cleanly without overwriting each other.
 */
const activeDocs = new Map();
const SAVE_DEBOUNCE_MS = 1200;

function getOrCreateEntry(docId) {
  const key = String(docId);
  let entry = activeDocs.get(key);
  if (!entry) {
    entry = {
      ydoc: new Y.Doc(),
      clients: new Set(),
      saveTimer: null,
      dirty: false,
      loaded: false,
      lastEditorId: null,
      lastHtml: null,
      lastTitle: null,
    };
    activeDocs.set(key, entry);
  }
  return entry;
}

export async function loadYDoc(docId) {
  const key = String(docId);
  const entry = getOrCreateEntry(key);
  if (entry.loaded) return entry;

  const dbDoc = await Document.findById(key).select('yjsState content title lastEditedBy').lean();
  if (!dbDoc) {
    activeDocs.delete(key);
    return null;
  }

  if (dbDoc.yjsState) {
    try {
      const update = Buffer.from(dbDoc.yjsState, 'base64');
      if (update.length > 0) {
        Y.applyUpdate(entry.ydoc, new Uint8Array(update), 'db-load');
      }
    } catch (err) {
      console.error(`[DocSync] Corrupt yjsState for doc ${key}, starting fresh CRDT:`, err.message);
    }
  }

  entry.lastHtml = dbDoc.content || '<p></p>';
  entry.lastTitle = dbDoc.title || 'Untitled Document';
  entry.lastEditorId = dbDoc.lastEditedBy ? String(dbDoc.lastEditedBy) : null;
  entry.loaded = true;
  return entry;
}

export function getEncodedState(entry) {
  const fullUpdate = Y.encodeStateAsUpdate(entry.ydoc);
  return Buffer.from(fullUpdate);
}

export function getEncodedStateVector(entry) {
  const sv = Y.encodeStateVector(entry.ydoc);
  return Buffer.from(sv);
}

export function getDiffUpdate(entry, clientStateVectorBuffer) {
  const sv = new Uint8Array(clientStateVectorBuffer);
  return Buffer.from(Y.encodeStateAsUpdate(entry.ydoc, sv));
}

export async function applyClientUpdate(docId, updateBuffer, userId) {
  const entry = await loadYDoc(docId);
  if (!entry) return null;

  Y.applyUpdate(entry.ydoc, new Uint8Array(updateBuffer), `user:${userId}`);
  entry.dirty = true;
  entry.lastEditorId = String(userId);
  schedulePersist(docId);
  return entry;
}

export function setEntrySnapshot(docId, { html, title, userId }) {
  const entry = activeDocs.get(String(docId));
  if (!entry) return;
  if (typeof html === 'string') {
    entry.lastHtml = sanitizeHtmlContent(html);
  }
  if (typeof title === 'string') {
    entry.lastTitle = title.trim().slice(0, 160) || 'Untitled Document';
  }
  if (userId) entry.lastEditorId = String(userId);
  entry.dirty = true;
  schedulePersist(docId);
}

export function schedulePersist(docId) {
  const key = String(docId);
  const entry = activeDocs.get(key);
  if (!entry) return;

  if (entry.saveTimer) {
    clearTimeout(entry.saveTimer);
  }

  entry.saveTimer = setTimeout(() => {
    persistDocNow(key).catch((err) => {
      console.error(`[DocSync] Failed to persist doc ${key}:`, err.message);
    });
  }, SAVE_DEBOUNCE_MS);
}

export async function persistDocNow(docId, { createVersion = false, summary = '', userId = null } = {}) {
  const key = String(docId);
  const entry = activeDocs.get(key);
  if (!entry) {
    return Document.findById(key);
  }

  if (entry.saveTimer) {
    clearTimeout(entry.saveTimer);
    entry.saveTimer = null;
  }

  const stateBase64 = getEncodedState(entry).toString('base64');
  const update = {
    yjsState: stateBase64,
    lastSavedAt: new Date(),
  };

  if (typeof entry.lastHtml === 'string') {
    update.content = entry.lastHtml;
    update.plainText = stripHtmlToText(entry.lastHtml);
  }
  if (typeof entry.lastTitle === 'string') {
    update.title = entry.lastTitle;
  }
  const editorId = userId || entry.lastEditorId;
  if (editorId) {
    update.lastEditedBy = editorId;
  }

  const updated = await Document.findByIdAndUpdate(
    key,
    {
      $set: update,
      ...(entry.dirty || createVersion ? { $inc: { version: 1 } } : {}),
    },
    { new: true }
  );

  entry.dirty = false;

  if (createVersion && updated) {
    await DocumentVersion.create({
      document: updated._id,
      versionNumber: updated.version,
      title: updated.title,
      content: updated.content,
      yjsState: updated.yjsState,
      summary: summary || `Saved version v${updated.version}`,
      createdBy: editorId || updated.lastEditedBy,
    });
  }

  return updated;
}

/**
 * Replaces an active Y.Doc state when restoring a previous version and returns
 * the new state update so connected clients reset cleanly without conflict.
 */
export async function resetDocFromVersion(docId, versionDoc, userId) {
  const key = String(docId);
  let entry = activeDocs.get(key);

  const freshDoc = new Y.Doc();
  if (versionDoc.yjsState) {
    try {
      const buf = Buffer.from(versionDoc.yjsState, 'base64');
      if (buf.length > 0) {
        Y.applyUpdate(freshDoc, new Uint8Array(buf), 'version-restore');
      }
    } catch (err) {
      console.error('[DocSync] Could not apply version yjsState:', err.message);
    }
  }

  if (entry) {
    if (entry.saveTimer) clearTimeout(entry.saveTimer);
    entry.ydoc.destroy();
    entry.ydoc = freshDoc;
    entry.lastHtml = versionDoc.content || '<p></p>';
    entry.lastTitle = versionDoc.title || 'Untitled Document';
    entry.lastEditorId = String(userId);
    entry.dirty = false;
    entry.loaded = true;
  } else {
    entry = {
      ydoc: freshDoc,
      clients: new Set(),
      saveTimer: null,
      dirty: false,
      loaded: true,
      lastEditorId: String(userId),
      lastHtml: versionDoc.content || '<p></p>',
      lastTitle: versionDoc.title || 'Untitled Document',
    };
    activeDocs.set(key, entry);
  }

  const nextStateBase64 = getEncodedState(entry).toString('base64');
  const updated = await Document.findByIdAndUpdate(
    key,
    {
      $set: {
        title: versionDoc.title,
        content: versionDoc.content,
        plainText: stripHtmlToText(versionDoc.content),
        yjsState: nextStateBase64,
        lastEditedBy: userId,
        lastSavedAt: new Date(),
      },
      $inc: { version: 1 },
    },
    { new: true }
  );

  await DocumentVersion.create({
    document: updated._id,
    versionNumber: updated.version,
    title: updated.title,
    content: updated.content,
    yjsState: updated.yjsState,
    summary: `Restored from version v${versionDoc.versionNumber}`,
    createdBy: userId,
  });

  return {
    updated,
    stateUpdate: getEncodedState(entry),
  };
}

export function trackDocClientJoin(docId, socketId) {
  const entry = getOrCreateEntry(docId);
  entry.clients.add(socketId);
  return entry.clients.size;
}

export async function trackDocClientLeave(docId, socketId) {
  const key = String(docId);
  const entry = activeDocs.get(key);
  if (!entry) return;

  entry.clients.delete(socketId);
  if (entry.clients.size === 0) {
    if (entry.dirty) {
      await persistDocNow(key).catch(() => {});
    }
    if (entry.saveTimer) clearTimeout(entry.saveTimer);
    entry.ydoc.destroy();
    activeDocs.delete(key);
  }
}

export async function flushAllActiveDocs() {
  const promises = [];
  for (const [docId, entry] of activeDocs.entries()) {
    if (entry.dirty) {
      promises.push(persistDocNow(docId).catch(() => {}));
    }
  }
  await Promise.all(promises);
}
