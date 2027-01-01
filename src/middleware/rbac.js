import mongoose from 'mongoose';
import { WorkspaceMember, ROLE_RANK } from '../models/WorkspaceMember.js';
import { Document } from '../models/Document.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);
}

/**
 * Ensures the authenticated user belongs to the workspace in req.params.workspaceId
 * (or fallback source) and meets at least the minimum role.
 */
export function requireWorkspaceRole(minRole = 'viewer', getWorkspaceId = (req) => req.params.workspaceId) {
  return asyncHandler(async (req, _res, next) => {
    const workspaceId = getWorkspaceId(req);
    if (!workspaceId || !isValidObjectId(workspaceId)) {
      throw new ApiError(400, 'Invalid workspace identifier.');
    }

    const membership = await WorkspaceMember.findOne({
      workspace: workspaceId,
      user: req.user._id,
    }).lean();

    if (!membership) {
      throw new ApiError(403, 'You do not have access to this workspace.');
    }

    const userRank = ROLE_RANK[membership.role] || 0;
    const requiredRank = ROLE_RANK[minRole] || 0;

    if (userRank < requiredRank) {
      throw new ApiError(
        403,
        `Insufficient permissions. This action requires at least the "${minRole}" role.`
      );
    }

    req.workspaceId = String(workspaceId);
    req.membership = membership;
    next();
  });
}

/**
 * Computes effective document access level ('none' | 'view' | 'edit' | 'manage') for a user.
 */
export async function resolveDocumentAccess(docOrId, userId) {
  const doc = typeof docOrId === 'string' || docOrId instanceof mongoose.Types.ObjectId
    ? await Document.findById(docOrId).lean()
    : docOrId;

  if (!doc) return { doc: null, access: 'none', membership: null };

  const membership = await WorkspaceMember.findOne({
    workspace: doc.workspace,
    user: userId,
  }).lean();

  if (!membership) {
    return { doc, access: 'none', membership: null };
  }

  // Workspace owner/admin always have manage rights
  if (membership.role === 'owner' || membership.role === 'admin') {
    return { doc, access: 'manage', membership };
  }

  // Author can always manage their document
  if (String(doc.author) === String(userId)) {
    return { doc, access: 'manage', membership };
  }

  // Explicit per-user permission override
  const explicit = (doc.permissions || []).find((p) => String(p.user) === String(userId));
  if (explicit) {
    if (membership.role === 'viewer') {
      return { doc, access: 'view', membership };
    }
    return { doc, access: explicit.permission === 'edit' ? 'edit' : 'view', membership };
  }

  if (doc.visibility === 'restricted') {
    return { doc, access: 'none', membership };
  }

  // Workspace-wide visibility
  if (membership.role === 'viewer') {
    return { doc, access: 'view', membership };
  }

  return { doc, access: doc.workspacePermission === 'view' ? 'view' : 'edit', membership };
}

export function requireDocumentAccess(minAccess = 'view') {
  const rank = { none: 0, view: 1, edit: 2, manage: 3 };
  return asyncHandler(async (req, _res, next) => {
    const docId = req.params.docId || req.params.id;
    if (!docId || !isValidObjectId(docId)) {
      throw new ApiError(400, 'Invalid document identifier.');
    }

    const { doc, access, membership } = await resolveDocumentAccess(docId, req.user._id);
    if (!doc) {
      throw new ApiError(404, 'Document not found.');
    }
    if ((rank[access] || 0) < (rank[minAccess] || 1)) {
      throw new ApiError(403, `You need "${minAccess}" access for this document.`);
    }

    req.document = doc;
    req.documentAccess = access;
    req.membership = membership;
    req.workspaceId = String(doc.workspace);
    next();
  });
}
