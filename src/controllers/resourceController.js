import fs from 'fs';
import { Resource } from '../models/Resource.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { escapeRegex } from '../utils/slug.js';
import { isValidObjectId } from '../middleware/rbac.js';
import { deleteStoredFile, resolveSafeUploadPath } from '../services/storageService.js';
import { logActivity } from '../services/activityService.js';

export const listResources = asyncHandler(async (req, res) => {
  const { projectId, kind, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 24);

  const filter = { workspace: req.workspaceId };
  if (projectId && isValidObjectId(projectId)) filter.project = projectId;
  if (['file', 'link'].includes(kind)) filter.kind = kind;

  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { originalName: rx }, { tags: rx }];
  }

  const [resources, total] = await Promise.all([
    Resource.find(filter)
      .populate('project', 'name key')
      .populate('uploadedBy', 'name email avatarUrl')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Resource.countDocuments(filter),
  ]);

  // Strip internal storedName
  const sanitized = resources.map(({ storedName: _omit, ...rest }) => rest);

  res.json({
    success: true,
    data: {
      resources: sanitized,
      pagination: buildPaginationMeta(total, page, limit),
    },
  });
});

export const uploadResource = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please attach a file to upload.');
  }

  const { title, description, project, tags } = req.body;
  const parsedTags =
    typeof tags === 'string'
      ? tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8)
      : Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
      : [];

  const resource = await Resource.create({
    workspace: req.workspaceId,
    project: project && isValidObjectId(project) ? project : null,
    title: (title || req.file.originalname).trim().slice(0, 160),
    description: (description || '').trim(),
    kind: 'file',
    originalName: req.file.originalname,
    storedName: req.file.filename,
    folder: 'resources',
    mimeType: req.file.mimetype,
    size: req.file.size,
    tags: parsedTags,
    uploadedBy: req.user._id,
  });

  await logActivity({
    workspace: req.workspaceId,
    project: resource.project,
    actor: req.user._id,
    action: 'resource.uploaded',
    targetType: 'resource',
    targetId: resource._id,
    summary: `${req.user.name} uploaded "${resource.title}"`,
  });

  const populated = await Resource.findById(resource._id)
    .populate('project', 'name key')
    .populate('uploadedBy', 'name email avatarUrl');

  res.status(201).json({
    success: true,
    message: 'File uploaded to workspace resources.',
    data: { resource: populated.toJSON() },
  });
});

export const shareLinkResource = asyncHandler(async (req, res) => {
  const { title, url, description, project, tags } = req.body;

  let validatedUrl;
  try {
    const parsed = new URL(String(url).trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Only http and https URLs are allowed.');
    }
    validatedUrl = parsed.toString();
  } catch {
    throw new ApiError(400, 'Please provide a valid http(s) URL.');
  }

  const parsedTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
    : [];

  const resource = await Resource.create({
    workspace: req.workspaceId,
    project: project && isValidObjectId(project) ? project : null,
    title: title.trim().slice(0, 160),
    description: (description || '').trim(),
    kind: 'link',
    url: validatedUrl,
    tags: parsedTags,
    uploadedBy: req.user._id,
  });

  await logActivity({
    workspace: req.workspaceId,
    project: resource.project,
    actor: req.user._id,
    action: 'resource.link_shared',
    targetType: 'resource',
    targetId: resource._id,
    summary: `${req.user.name} shared link "${resource.title}"`,
  });

  const populated = await Resource.findById(resource._id)
    .populate('project', 'name key')
    .populate('uploadedBy', 'name email avatarUrl');

  res.status(201).json({
    success: true,
    message: 'Link shared with workspace.',
    data: { resource: populated.toJSON() },
  });
});

export const downloadResource = asyncHandler(async (req, res) => {
  const { resourceId } = req.params;
  if (!isValidObjectId(resourceId)) {
    throw new ApiError(400, 'Invalid resource ID.');
  }

  const resource = await Resource.findById(resourceId);
  if (!resource || resource.kind !== 'file') {
    throw new ApiError(404, 'File resource not found.');
  }

  const membership = await WorkspaceMember.findOne({
    workspace: resource.workspace,
    user: req.user._id,
  }).lean();

  if (!membership) {
    throw new ApiError(403, 'You do not have permission to download this file.');
  }

  const filePath = resolveSafeUploadPath(resource.folder || 'resources', resource.storedName);
  if (!filePath || !fs.existsSync(filePath)) {
    throw new ApiError(404, 'File is no longer available on disk.');
  }

  resource.downloads += 1;
  await resource.save({ validateBeforeSave: false });

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(filePath, resource.originalName || 'download');
});

export const deleteResource = asyncHandler(async (req, res) => {
  const { resourceId } = req.params;
  if (!isValidObjectId(resourceId)) {
    throw new ApiError(400, 'Invalid resource ID.');
  }

  const resource = await Resource.findById(resourceId);
  if (!resource) throw new ApiError(404, 'Resource not found.');

  const membership = await WorkspaceMember.findOne({
    workspace: resource.workspace,
    user: req.user._id,
  }).lean();

  if (!membership) {
    throw new ApiError(403, 'Access denied.');
  }

  const canDelete =
    String(resource.uploadedBy) === String(req.user._id) ||
    ['owner', 'admin'].includes(membership.role);

  if (!canDelete) {
    throw new ApiError(403, 'Only the uploader or a workspace admin can delete this resource.');
  }

  if (resource.kind === 'file' && resource.storedName) {
    deleteStoredFile(resource.folder || 'resources', resource.storedName);
  }

  await Resource.deleteOne({ _id: resource._id });

  await logActivity({
    workspace: resource.workspace,
    project: resource.project,
    actor: req.user._id,
    action: 'resource.deleted',
    targetType: 'resource',
    targetId: resource._id,
    summary: `${req.user.name} removed resource "${resource.title}"`,
  });

  res.json({ success: true, message: 'Resource deleted.' });
});
