import { Document } from '../models/Document.js';
import { DocumentVersion } from '../models/DocumentVersion.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { escapeRegex, generateRawToken } from '../utils/slug.js';
import { sanitizeHtmlContent, stripHtmlToText } from '../middleware/sanitize.js';
import { isValidObjectId } from '../middleware/rbac.js';
import { logActivity } from '../services/activityService.js';
import { notifyMany } from '../services/notificationService.js';
import {
  persistDocNow,
  resetDocFromVersion,
  setEntrySnapshot,
} from '../services/documentSyncService.js';

let ioRef = null;
export function setDocumentSocket(io) {
  ioRef = io;
}

export const listDocuments = asyncHandler(async (req, res) => {
  const { projectId, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 30);

  const isPrivileged = ['owner', 'admin'].includes(req.membership.role);
  const filter = { workspace: req.workspaceId };

  if (!isPrivileged) {
    filter.$or = [
      { visibility: 'workspace' },
      { author: req.user._id },
      { 'permissions.user': req.user._id },
    ];
  }

  if (projectId && isValidObjectId(projectId)) {
    filter.project = projectId;
  }

  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    const searchClause = [{ title: rx }, { plainText: rx }, { tags: rx }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
      delete filter.$or;
    } else {
      filter.$or = searchClause;
    }
  }

  const [documents, total] = await Promise.all([
    Document.find(filter)
      .select('title project version visibility workspacePermission isShareLinkEnabled tags author lastEditedBy lastSavedAt updatedAt createdAt plainText')
      .populate('project', 'name key status')
      .populate('author', 'name avatarUrl')
      .populate('lastEditedBy', 'name avatarUrl')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Document.countDocuments(filter),
  ]);

  const enriched = documents.map((d) => ({
    ...d,
    excerpt: (d.plainText || '').slice(0, 140),
    plainText: undefined,
  }));

  res.json({
    success: true,
    data: {
      documents: enriched,
      pagination: buildPaginationMeta(total, page, limit),
    },
  });
});

export const createDocument = asyncHandler(async (req, res) => {
  const { title, content, project, visibility, workspacePermission, tags } = req.body;
  const safeContent = sanitizeHtmlContent(content || '<p></p>');

  const doc = await Document.create({
    workspace: req.workspaceId,
    project: project && isValidObjectId(project) ? project : null,
    title: (title || 'Untitled Document').trim().slice(0, 160),
    content: safeContent,
    plainText: stripHtmlToText(safeContent),
    visibility: visibility === 'restricted' ? 'restricted' : 'workspace',
    workspacePermission: workspacePermission === 'view' ? 'view' : 'edit',
    tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8) : [],
    author: req.user._id,
    lastEditedBy: req.user._id,
    lastSavedAt: new Date(),
  });

  await DocumentVersion.create({
    document: doc._id,
    versionNumber: 1,
    title: doc.title,
    content: doc.content,
    yjsState: '',
    summary: 'Initial document created',
    createdBy: req.user._id,
  });

  await logActivity({
    workspace: req.workspaceId,
    project: doc.project,
    actor: req.user._id,
    action: 'document.created',
    targetType: 'document',
    targetId: doc._id,
    summary: `${req.user.name} created document "${doc.title}"`,
  });

  const populated = await Document.findById(doc._id)
    .populate('project', 'name key')
    .populate('author', 'name email avatarUrl')
    .populate('lastEditedBy', 'name avatarUrl')
    .lean();

  res.status(201).json({
    success: true,
    message: 'Document created.',
    data: { document: populated, access: 'manage' },
  });
});

export const getDocumentById = asyncHandler(async (req, res) => {
  const doc = await Document.findById(req.document._id)
    .populate('workspace', 'name slug accentColor')
    .populate('project', 'name key status')
    .populate('author', 'name email avatarUrl')
    .populate('lastEditedBy', 'name email avatarUrl')
    .populate('permissions.user', 'name email avatarUrl jobTitle')
    .lean();

  res.json({
    success: true,
    data: {
      document: doc,
      access: req.documentAccess,
    },
  });
});

export const updateDocument = asyncHandler(async (req, res) => {
  const docId = req.document._id;
  const { title, content, project, tags, baseVersion, createSnapshot, snapshotSummary } = req.body;

  // Optimistic concurrency guard when caller supplies baseVersion
  if (typeof baseVersion === 'number' && baseVersion !== req.document.version) {
    throw new ApiError(
      409,
      'This document was updated by another collaborator. Refresh or merge before saving.',
      { currentVersion: req.document.version }
    );
  }

  const updates = {
    lastEditedBy: req.user._id,
    lastSavedAt: new Date(),
  };

  if (typeof title === 'string') {
    updates.title = title.trim().slice(0, 160) || 'Untitled Document';
  }
  if (typeof content === 'string') {
    updates.content = sanitizeHtmlContent(content);
    updates.plainText = stripHtmlToText(updates.content);
  }
  if (project !== undefined) {
    updates.project = project && isValidObjectId(project) ? project : null;
  }
  if (Array.isArray(tags)) {
    updates.tags = tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
  }

  const updated = await Document.findByIdAndUpdate(
    docId,
    {
      $set: updates,
      $inc: { version: 1 },
    },
    { new: true }
  )
    .populate('project', 'name key')
    .populate('lastEditedBy', 'name email avatarUrl')
    .populate('author', 'name email avatarUrl');

  // Keep in-memory collaborative snapshot aligned
  setEntrySnapshot(docId, {
    html: updated.content,
    title: updated.title,
    userId: req.user._id,
  });

  if (createSnapshot) {
    await DocumentVersion.create({
      document: updated._id,
      versionNumber: updated.version,
      title: updated.title,
      content: updated.content,
      yjsState: updated.yjsState || '',
      summary: snapshotSummary || `Saved version v${updated.version}`,
      createdBy: req.user._id,
    });

    await logActivity({
      workspace: updated.workspace,
      project: updated.project?._id || null,
      actor: req.user._id,
      action: 'document.version_saved',
      targetType: 'document',
      targetId: updated._id,
      summary: `${req.user.name} saved version v${updated.version} of "${updated.title}"`,
    });
  }

  if (ioRef && typeof title === 'string') {
    ioRef.to(`doc:${docId}`).emit('doc:meta_updated', {
      docId: String(docId),
      title: updated.title,
      version: updated.version,
      updatedBy: { _id: req.user._id, name: req.user.name },
    });
  }

  res.json({
    success: true,
    message: createSnapshot ? 'Snapshot saved to version history.' : 'Document saved.',
    data: { document: updated },
  });
});

export const updateDocumentPermissions = asyncHandler(async (req, res) => {
  const { visibility, workspacePermission, permissions, isShareLinkEnabled, shareLinkPermission } = req.body;
  const doc = await Document.findById(req.document._id);
  if (!doc) throw new ApiError(404, 'Document not found.');

  if (['workspace', 'restricted'].includes(visibility)) doc.visibility = visibility;
  if (['edit', 'view'].includes(workspacePermission)) doc.workspacePermission = workspacePermission;
  if (typeof isShareLinkEnabled === 'boolean') {
    doc.isShareLinkEnabled = isShareLinkEnabled;
    if (isShareLinkEnabled && !doc.shareToken) {
      doc.shareToken = generateRawToken(16);
    }
  }
  if (['view', 'edit'].includes(shareLinkPermission)) {
    doc.shareLinkPermission = shareLinkPermission;
  }

  if (Array.isArray(permissions)) {
    const userIds = permissions.map((p) => p.user).filter((id) => isValidObjectId(id));
    const validMembers = await WorkspaceMember.find({
      workspace: doc.workspace,
      user: { $in: userIds },
    })
      .select('user')
      .lean();
    const validSet = new Set(validMembers.map((m) => String(m.user)));

    doc.permissions = permissions
      .filter((p) => validSet.has(String(p.user)))
      .map((p) => ({
        user: p.user,
        permission: p.permission === 'view' ? 'view' : 'edit',
      }));

    await notifyMany(
      doc.permissions.map((p) => p.user),
      {
        actor: req.user._id,
        workspace: doc.workspace,
        type: 'document_update',
        title: `Shared document: ${doc.title}`,
        message: `${req.user.name} updated your access to "${doc.title}".`,
        link: `/workspaces/${doc.workspace}/documents/${doc._id}`,
      }
    );
  }

  await doc.save();

  const populated = await Document.findById(doc._id)
    .populate('permissions.user', 'name email avatarUrl jobTitle')
    .lean();

  await logActivity({
    workspace: doc.workspace,
    project: doc.project,
    actor: req.user._id,
    action: 'document.permissions_updated',
    targetType: 'document',
    targetId: doc._id,
    summary: `${req.user.name} updated sharing settings on "${doc.title}"`,
  });

  res.json({
    success: true,
    message: 'Sharing and permissions updated.',
    data: { document: populated },
  });
});

export const getSharedDocument = asyncHandler(async (req, res) => {
  const { shareToken } = req.params;
  const doc = await Document.findOne({ shareToken, isShareLinkEnabled: true })
    .select('title content version lastSavedAt updatedAt shareLinkPermission author workspace')
    .populate('author', 'name avatarUrl')
    .populate('workspace', 'name accentColor')
    .lean();

  if (!doc) {
    throw new ApiError(404, 'Shared document link is invalid or disabled.');
  }

  res.json({ success: true, data: { document: doc } });
});

export const listVersions = asyncHandler(async (req, res) => {
  const versions = await DocumentVersion.find({ document: req.document._id })
    .populate('createdBy', 'name email avatarUrl')
    .sort({ versionNumber: -1 })
    .limit(50)
    .lean();

  res.json({ success: true, data: { versions } });
});

export const createVersionSnapshot = asyncHandler(async (req, res) => {
  const summary = String(req.body.summary || 'Manual snapshot').trim().slice(0, 240);

  // If active in Yjs memory, flush it first; otherwise snapshot from DB
  const updated = await persistDocNow(req.document._id, {
    createVersion: true,
    summary,
    userId: req.user._id,
  });

  const latestVersion = await DocumentVersion.findOne({
    document: req.document._id,
    versionNumber: updated.version,
  })
    .populate('createdBy', 'name email avatarUrl')
    .lean();

  const members = await WorkspaceMember.find({ workspace: req.document.workspace })
    .select('user')
    .lean();

  await notifyMany(
    members.map((m) => m.user),
    {
      actor: req.user._id,
      workspace: req.document.workspace,
      type: 'document_update',
      title: `Updated: ${updated.title}`,
      message: `${req.user.name} saved snapshot v${updated.version}: ${summary}`,
      link: `/workspaces/${req.document.workspace}/documents/${updated._id}`,
    }
  );

  await logActivity({
    workspace: req.document.workspace,
    project: req.document.project,
    actor: req.user._id,
    action: 'document.version_saved',
    targetType: 'document',
    targetId: updated._id,
    summary: `${req.user.name} saved snapshot v${updated.version} of "${updated.title}"`,
  });

  res.status(201).json({
    success: true,
    message: 'Version snapshot saved.',
    data: { version: latestVersion, documentVersion: updated.version },
  });
});

export const restoreVersion = asyncHandler(async (req, res) => {
  const { versionId } = req.params;
  if (!isValidObjectId(versionId)) {
    throw new ApiError(400, 'Invalid version ID.');
  }

  const versionDoc = await DocumentVersion.findOne({
    _id: versionId,
    document: req.document._id,
  });

  if (!versionDoc) {
    throw new ApiError(404, 'Version snapshot not found.');
  }

  const { updated, stateUpdate } = await resetDocFromVersion(
    req.document._id,
    versionDoc,
    req.user._id
  );

  if (ioRef) {
    ioRef.to(`doc:${req.document._id}`).emit('doc:restored', {
      docId: String(req.document._id),
      title: updated.title,
      content: updated.content,
      version: updated.version,
      stateUpdate: Array.from(stateUpdate),
      restoredBy: { _id: req.user._id, name: req.user.name },
      restoredFromVersion: versionDoc.versionNumber,
    });
  }

  await logActivity({
    workspace: req.document.workspace,
    project: req.document.project,
    actor: req.user._id,
    action: 'document.restored',
    targetType: 'document',
    targetId: updated._id,
    summary: `${req.user.name} restored "${updated.title}" to version v${versionDoc.versionNumber}`,
  });

  res.json({
    success: true,
    message: `Restored to version v${versionDoc.versionNumber}.`,
    data: { document: updated },
  });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  await DocumentVersion.deleteMany({ document: req.document._id });
  await Document.findByIdAndDelete(req.document._id);

  await logActivity({
    workspace: req.document.workspace,
    project: req.document.project,
    actor: req.user._id,
    action: 'document.deleted',
    targetType: 'document',
    targetId: req.document._id,
    summary: `${req.user.name} deleted document "${req.document.title}"`,
  });

  res.json({ success: true, message: 'Document deleted.' });
});
