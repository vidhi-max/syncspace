import { Project, PROJECT_STATUSES, PROJECT_PRIORITIES } from '../models/Project.js';
import { Document } from '../models/Document.js';
import { Resource } from '../models/Resource.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { escapeRegex } from '../utils/slug.js';
import { logActivity } from '../services/activityService.js';
import { notifyMany } from '../services/notificationService.js';

export const listProjects = asyncHandler(async (req, res) => {
  const { status, search, includeArchived } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 24);

  const filter = { workspace: req.workspaceId };
  if (status && PROJECT_STATUSES.includes(status)) {
    filter.status = status;
  } else if (includeArchived !== 'true') {
    filter.status = { $ne: 'archived' };
  }

  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { key: rx }, { tags: rx }];
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('members', 'name email avatarUrl jobTitle')
      .populate('createdBy', 'name avatarUrl')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Project.countDocuments(filter),
  ]);

  const projectIds = projects.map((p) => p._id);
  const [docCounts, resourceCounts] = await Promise.all([
    Document.aggregate([
      { $match: { project: { $in: projectIds } } },
      { $group: { _id: '$project', count: { $sum: 1 } } },
    ]),
    Resource.aggregate([
      { $match: { project: { $in: projectIds } } },
      { $group: { _id: '$project', count: { $sum: 1 } } },
    ]),
  ]);

  const dMap = Object.fromEntries(docCounts.map((r) => [String(r._id), r.count]));
  const rMap = Object.fromEntries(resourceCounts.map((r) => [String(r._id), r.count]));

  const enriched = projects.map((p) => ({
    ...p,
    counts: {
      documents: dMap[String(p._id)] || 0,
      resources: rMap[String(p._id)] || 0,
    },
  }));

  res.json({
    success: true,
    data: {
      projects: enriched,
      pagination: buildPaginationMeta(total, page, limit),
    },
  });
});

export const createProject = asyncHandler(async (req, res) => {
  const { name, key, description, status, priority, deadline, members = [], tags = [] } = req.body;

  // Ensure assigned members actually belong to the workspace
  const requestedIds = Array.from(new Set([String(req.user._id), ...members.map(String)]));
  const validMemberships = await WorkspaceMember.find({
    workspace: req.workspaceId,
    user: { $in: requestedIds },
  })
    .select('user')
    .lean();
  const validMemberIds = validMemberships.map((m) => m.user);

  const autoKey = (key || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || 'PRJ').toUpperCase();

  const project = await Project.create({
    workspace: req.workspaceId,
    name: name.trim(),
    key: autoKey,
    description: (description || '').trim(),
    status: PROJECT_STATUSES.includes(status) ? status : 'active',
    priority: PROJECT_PRIORITIES.includes(priority) ? priority : 'medium',
    deadline: deadline ? new Date(deadline) : null,
    tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8) : [],
    members: validMemberIds,
    createdBy: req.user._id,
  });

  const populated = await Project.findById(project._id)
    .populate('members', 'name email avatarUrl jobTitle')
    .populate('createdBy', 'name avatarUrl')
    .lean();

  await logActivity({
    workspace: req.workspaceId,
    project: project._id,
    actor: req.user._id,
    action: 'project.created',
    targetType: 'project',
    targetId: project._id,
    summary: `${req.user.name} created project "${project.name}"`,
  });

  await notifyMany(validMemberIds, {
    actor: req.user._id,
    workspace: req.workspaceId,
    type: 'project_assignment',
    title: `Assigned to ${project.name}`,
    message: `${req.user.name} added you to project "${project.name}".`,
    link: `/workspaces/${req.workspaceId}/projects/${project._id}`,
    metadata: { projectId: project._id },
  });

  res.status(201).json({
    success: true,
    message: 'Project created.',
    data: { project: { ...populated, counts: { documents: 0, resources: 0 } } },
  });
});

export const getProjectById = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const project = await Project.findOne({ _id: projectId, workspace: req.workspaceId })
    .populate('members', 'name email avatarUrl jobTitle isOnline')
    .populate('createdBy', 'name email avatarUrl')
    .lean();

  if (!project) throw new ApiError(404, 'Project not found.');

  const [documents, resources, activity] = await Promise.all([
    Document.find({ workspace: req.workspaceId, project: projectId })
      .select('title version lastEditedBy lastSavedAt updatedAt tags visibility')
      .populate('lastEditedBy', 'name avatarUrl')
      .sort({ updatedAt: -1 })
      .lean(),
    Resource.find({ workspace: req.workspaceId, project: projectId })
      .populate('uploadedBy', 'name avatarUrl')
      .sort({ createdAt: -1 })
      .lean(),
    ActivityLog.find({ workspace: req.workspaceId, project: projectId })
      .populate('actor', 'name avatarUrl')
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);

  res.json({
    success: true,
    data: { project, documents, resources, activity },
  });
});

export const updateProject = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const existing = await Project.findOne({ _id: projectId, workspace: req.workspaceId });
  if (!existing) throw new ApiError(404, 'Project not found.');

  const prevMemberSet = new Set(existing.members.map(String));

  if (typeof req.body.name === 'string') existing.name = req.body.name.trim();
  if (typeof req.body.key === 'string') existing.key = req.body.key.trim().toUpperCase().slice(0, 10);
  if (typeof req.body.description === 'string') existing.description = req.body.description.trim();
  if (PROJECT_STATUSES.includes(req.body.status)) {
    existing.status = req.body.status;
    existing.archivedAt = req.body.status === 'archived' ? new Date() : null;
  }
  if (PROJECT_PRIORITIES.includes(req.body.priority)) existing.priority = req.body.priority;
  if (req.body.deadline !== undefined) {
    existing.deadline = req.body.deadline ? new Date(req.body.deadline) : null;
  }
  if (typeof req.body.progress === 'number') {
    existing.progress = Math.min(100, Math.max(0, Math.round(req.body.progress)));
  }
  if (Array.isArray(req.body.tags)) {
    existing.tags = req.body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
  }

  let newlyAdded = [];
  if (Array.isArray(req.body.members)) {
    const validMemberships = await WorkspaceMember.find({
      workspace: req.workspaceId,
      user: { $in: req.body.members },
    })
      .select('user')
      .lean();
    const validIds = validMemberships.map((m) => m.user);
    newlyAdded = validIds.filter((id) => !prevMemberSet.has(String(id)));
    existing.members = validIds;
  }

  await existing.save();

  const populated = await Project.findById(existing._id)
    .populate('members', 'name email avatarUrl jobTitle isOnline')
    .populate('createdBy', 'name avatarUrl')
    .lean();

  await logActivity({
    workspace: req.workspaceId,
    project: existing._id,
    actor: req.user._id,
    action: existing.status === 'archived' ? 'project.archived' : 'project.updated',
    targetType: 'project',
    targetId: existing._id,
    summary:
      existing.status === 'archived'
        ? `${req.user.name} archived project "${existing.name}"`
        : `${req.user.name} updated project "${existing.name}"`,
  });

  if (newlyAdded.length > 0) {
    await notifyMany(newlyAdded, {
      actor: req.user._id,
      workspace: req.workspaceId,
      type: 'project_assignment',
      title: `Assigned to ${existing.name}`,
      message: `${req.user.name} assigned you to "${existing.name}".`,
      link: `/workspaces/${req.workspaceId}/projects/${existing._id}`,
    });
  }

  res.json({
    success: true,
    message: 'Project updated.',
    data: { project: populated },
  });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const project = await Project.findOneAndDelete({ _id: projectId, workspace: req.workspaceId });
  if (!project) throw new ApiError(404, 'Project not found.');

  await Document.updateMany({ project: projectId }, { $set: { project: null } });
  await Resource.updateMany({ project: projectId }, { $set: { project: null } });

  await logActivity({
    workspace: req.workspaceId,
    actor: req.user._id,
    action: 'project.deleted',
    targetType: 'project',
    targetId: project._id,
    summary: `${req.user.name} deleted project "${project.name}"`,
  });

  res.json({ success: true, message: 'Project deleted.' });
});
