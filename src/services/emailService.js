import env from '../config/env.js';

/**
 * In production, wire this module to SMTP / Resend / SES.
 * In development & testing, structured messages are logged safely without leaking secrets in prod.
 */
export async function sendPasswordResetEmail({ email, name, resetToken }) {
  const resetUrl = `${env.clientUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
  if (!env.isProd && !env.isTest) {
    console.log(`[Mail:PasswordReset] To: ${email} (${name}) | Link: ${resetUrl}`);
  }
  return { delivered: true, resetUrl: env.isProd ? undefined : resetUrl };
}

export async function sendWorkspaceInviteEmail({ email, workspaceName, inviterName, role, inviteToken }) {
  const acceptUrl = `${env.clientUrl}/dashboard?invite=${encodeURIComponent(inviteToken)}`;
  if (!env.isProd && !env.isTest) {
    console.log(
      `[Mail:Invite] To: ${email} | Workspace: ${workspaceName} (${role}) by ${inviterName} | Link: ${acceptUrl}`
    );
  }
  return { delivered: true, acceptUrl: env.isProd ? undefined : acceptUrl };
}
