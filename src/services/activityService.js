import { ActivityLog } from '../models/ActivityLog.js';

export async function logActivity({
  workspace,
  project = null,
  actor,
  action,
  targetType,
  targetId = null,
  summary,
  metadata = {},
}) {
  try {
    return await ActivityLog.create({
      workspace,
      project,
      actor,
      action,
      targetType,
      targetId,
      summary: String(summary || '').slice(0, 280),
      metadata,
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to record activity:', err.message);
    return null;
  }
}
