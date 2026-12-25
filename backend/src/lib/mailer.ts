import nodemailer from 'nodemailer';

export interface InviteEmailInput {
  to: string;
  recipientName: string;
  organizationName: string;
  roleNames: string[];
  inviteUrl: string;
  expiresAt: Date;
}

export interface EmailSendResult {
  deliveredVia: 'SMTP' | 'PREVIEW';
  messageId?: string;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const from =
    process.env.SMTP_FROM?.trim() ||
    user ||
    'no-reply@mahait-cloud-portal.local';
  const secure =
    process.env.SMTP_SECURE === 'true' || port === 465;

  if (!host || !user || !pass) {
    return null;
  }

  return { host, port, secure, user, pass, from };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendInviteEmail(
  input: InviteEmailInput
): Promise<EmailSendResult> {
  const smtp = getSmtpConfig();
  const expiryStr = input.expiresAt.toUTCString();
  const rolesText = input.roleNames.join(', ') || 'Portal User';

  if (!smtp) {
    console.info(
      `[mailer:PREVIEW] Invite for ${input.to} (${input.organizationName} / ${rolesText}) expires ${expiryStr}`
    );
    return { deliveredVia: 'PREVIEW' };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });

  const safeName = escapeHtml(input.recipientName);
  const safeOrg = escapeHtml(input.organizationName);
  const safeRoles = escapeHtml(rolesText);
  const safeUrl = escapeHtml(input.inviteUrl);

  const info = await transporter.sendMail({
    from: smtp.from,
    to: input.to,
    subject: `MahaIT Cloud Portal Invitation — ${input.organizationName}`,
    text: [
      `Hello ${input.recipientName},`,
      '',
      `You have been invited to the MahaIT Unified Cloud Services Management & Payment Portal for ${input.organizationName}.`,
      `Assigned Role(s): ${rolesText}`,
      '',
      `Complete your account setup and set your password using this one-time link (valid until ${expiryStr}):`,
      input.inviteUrl,
      '',
      'For security, do not share this link. If you were not expecting this invitation, please ignore this email.',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
        <div style="background: #0f295c; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
          <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85;">Government of Maharashtra • MahaIT</div>
          <h2 style="margin: 6px 0 0; font-size: 18px;">Unified Cloud Services Portal Invitation</h2>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <p style="margin-top: 0;">Hello <strong>${safeName}</strong>,</p>
          <p>You have been invited to join the portal for <strong>${safeOrg}</strong> with the following role(s):</p>
          <p style="background: #f1f5f9; padding: 10px 14px; border-radius: 6px; font-weight: 600;">${safeRoles}</p>
          <p>Click the button below to set your password and activate your login credentials. This one-time link expires on <strong>${escapeHtml(expiryStr)}</strong>.</p>
          <p style="margin: 24px 0;">
            <a href="${safeUrl}" style="background: #0f295c; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600; display: inline-block;">Set Password &amp; Activate Account</a>
          </p>
          <p style="font-size: 12px; color: #64748b;">Or copy and paste this URL into your browser:<br />${safeUrl}</p>
        </div>
      </div>
    `,
  });

  return {
    deliveredVia: 'SMTP',
    messageId: info.messageId,
  };
}
