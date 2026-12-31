import nodemailer from 'nodemailer';

export interface InviteEmailInput {
  to: string;
  recipientName: string;
  organizationName: string;
  roleNames: string[];
  inviteUrl: string;
  expiresAt: Date;
}

export interface TemporaryPasswordEmailInput {
  to: string;
  recipientName: string;
  organizationName: string;
  roleNames: string[];
  loginUrl: string;
  temporaryPassword: string;
  expiresAt: Date;
  phone?: string | null;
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
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (!host || !user || !pass) {
    return null;
  }

  return { host, port, secure, user, pass, from };
}

function createTransporter(smtp: NonNullable<ReturnType<typeof getSmtpConfig>>) {
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPortalLoginUrl(origin?: string): string {
  const configured = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
  const base = configured || origin?.trim().replace(/\/+$/, '') || 'http://localhost:3000';
  try {
    return `${new URL(base).origin}/login`;
  } catch {
    return 'http://localhost:3000/login';
  }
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

  const transporter = createTransporter(smtp);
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

export async function sendTemporaryPasswordEmail(
  input: TemporaryPasswordEmailInput
): Promise<EmailSendResult> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    throw new Error('SMTP is not configured on the server');
  }

  const expiryStr = input.expiresAt.toUTCString();
  const rolesText = input.roleNames.join(', ') || 'Portal User';
  const safeName = escapeHtml(input.recipientName);
  const safeOrg = escapeHtml(input.organizationName);
  const safeRoles = escapeHtml(rolesText);
  const safeUrl = escapeHtml(input.loginUrl);
  const safeEmail = escapeHtml(input.to);
  const safeTempPass = escapeHtml(input.temporaryPassword);
  const loginHint = input.phone
    ? `${input.to} or ${input.phone}`
    : input.to;

  const transporter = createTransporter(smtp);
  const info = await transporter.sendMail({
    from: smtp.from,
    to: input.to,
    subject: `Your MahaIT Cloud Portal Account — ${input.organizationName}`,
    text: [
      `Hello ${input.recipientName},`,
      '',
      `An account has been created for you on the MahaIT Unified Cloud Services Management & Payment Portal (${input.organizationName}).`,
      `Assigned Role(s): ${rolesText}`,
      '',
      `Login URL: ${input.loginUrl}`,
      `Email / Mobile: ${loginHint}`,
      `Temporary Password: ${input.temporaryPassword}`,
      '',
      `This temporary password expires on ${expiryStr}.`,
      'You will be required to set a new password on your first sign-in before accessing the portal.',
      '',
      'For security, do not share this email or password with anyone.',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
        <div style="background: #190e09; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
          <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85;">Government of Maharashtra • MahaIT</div>
          <h2 style="margin: 6px 0 0; font-size: 18px;">Portal Account Created</h2>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <p style="margin-top: 0;">Hello <strong>${safeName}</strong>,</p>
          <p>Your account for <strong>${safeOrg}</strong> is ready with the following role(s):</p>
          <p style="background: #f1f5f9; padding: 10px 14px; border-radius: 6px; font-weight: 600;">${safeRoles}</p>
          <div style="background: #fff7ed; border: 1px solid #fed7aa; padding: 14px 16px; border-radius: 6px; margin: 18px 0;">
            <p style="margin: 0 0 6px; font-size: 13px;"><strong>Sign-in Email:</strong> ${safeEmail}</p>
            ${input.phone ? `<p style="margin: 0 0 6px; font-size: 13px;"><strong>Mobile:</strong> ${escapeHtml(input.phone)}</p>` : ''}
            <p style="margin: 0; font-size: 13px;"><strong>Temporary Password:</strong> <code style="font-family: monospace; font-size: 14px; font-weight: 700; color: #9a3412;">${safeTempPass}</code></p>
          </div>
          <p style="font-size: 13px; color: #475569;">This temporary password expires on <strong>${escapeHtml(expiryStr)}</strong>. On your first sign-in, you must change it before accessing the dashboard.</p>
          <p style="margin: 24px 0;">
            <a href="${safeUrl}" style="background: #b94700; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600; display: inline-block;">Sign In to MahaIT Cloud Portal</a>
          </p>
          <p style="font-size: 12px; color: #64748b;">Or open: ${safeUrl}</p>
        </div>
      </div>
    `,
  });

  return {
    deliveredVia: 'SMTP',
    messageId: info.messageId,
  };
}

export interface NotificationEmailInput {
  to: string;
  recipientName?: string;
  title: string;
  message: string;
  actionUrl?: string;
  category?: 'SECURITY' | 'APPROVAL' | 'FINANCE' | 'ALERT' | 'INFO';
}

export async function sendNotificationEmail(
  input: NotificationEmailInput
): Promise<EmailSendResult> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    return { deliveredVia: 'PREVIEW' };
  }
  const safeName = escapeHtml(input.recipientName || 'Officer');
  const safeTitle = escapeHtml(input.title);
  const safeMessage = escapeHtml(input.message);
  const targetUrl = input.actionUrl
    ? input.actionUrl.startsWith('http')
      ? input.actionUrl
      : `${getPortalLoginUrl().replace(/\/login$/, '')}${input.actionUrl.startsWith('/') ? '' : '/'}${input.actionUrl}`
    : getPortalLoginUrl();
  const safeUrl = escapeHtml(targetUrl);
  const accent =
    input.category === 'SECURITY'
      ? '#b91c1c'
      : input.category === 'ALERT'
        ? '#c2410c'
        : input.category === 'FINANCE'
          ? '#0f766e'
          : '#b94700';

  const transporter = createTransporter(smtp);
  const info = await transporter.sendMail({
    from: smtp.from,
    to: input.to,
    subject: `MahaIT Cloud Portal — ${input.title}`,
    text: [
      `Hello ${input.recipientName || 'Officer'},`,
      '',
      input.title,
      input.message,
      '',
      `Open portal: ${targetUrl}`,
      '',
      'You can manage email notification preferences from your Profile page.',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
        <div style="background: #190e09; color: #ffffff; padding: 18px 24px; border-radius: 8px 8px 0 0;">
          <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85;">Government of Maharashtra • MahaIT</div>
          <h2 style="margin: 6px 0 0; font-size: 17px;">${safeTitle}</h2>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <p style="margin-top: 0;">Hello <strong>${safeName}</strong>,</p>
          <p style="font-size: 14px; line-height: 1.5; color: #334155;">${safeMessage}</p>
          <p style="margin: 22px 0;">
            <a href="${safeUrl}" style="background: ${accent}; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 600; display: inline-block;">Open in Portal</a>
          </p>
          <p style="font-size: 11px; color: #64748b; margin-bottom: 0;">Manage email notification preferences in your Profile page.</p>
        </div>
      </div>
    `,
  });

  return {
    deliveredVia: 'SMTP',
    messageId: info.messageId,
  };
}

export async function sendResetCodeEmail(
  to: string,
  code: string
): Promise<void> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    throw new Error('SMTP is not configured on the server');
  }

  const safeCode = escapeHtml(String(code).padStart(6, '0'));
  const loginUrl = escapeHtml(getPortalLoginUrl());

  const transporter = createTransporter(smtp);
  await transporter.sendMail({
    from: smtp.from,
    to,
    subject: 'MahaIT Cloud Portal — Password Reset Code',
    text: [
      'Hello,',
      '',
      `Your MahaIT Cloud Portal password reset verification code is: ${String(code).padStart(6, '0')}`,
      '',
      'This code expires in 10 minutes and can only be used once.',
      `Return to the sign-in page to enter this code: ${getPortalLoginUrl()}`,
      '',
      'If you did not request a password reset, you can safely ignore this email.',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
        <div style="background: #190e09; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
          <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85;">Government of Maharashtra • MahaIT</div>
          <h2 style="margin: 6px 0 0; font-size: 18px;">Password Reset Verification Code</h2>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <p style="margin-top: 0;">Hello,</p>
          <p>Use the verification code below to reset your MahaIT Cloud Portal password:</p>
          <div style="background: #f8fafc; border: 1px solid #cbd5e1; padding: 16px; border-radius: 6px; text-align: center; margin: 18px 0;">
            <span style="font-family: monospace; font-size: 28px; font-weight: 700; letter-spacing: 0.25em; color: #190e09;">${safeCode}</span>
          </div>
          <p style="font-size: 13px; color: #475569;">This code expires in <strong>10 minutes</strong> and can only be used once.</p>
          <p style="margin: 20px 0;">
            <a href="${loginUrl}" style="background: #b94700; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 600; display: inline-block;">Open Sign-In Page</a>
          </p>
          <p style="font-size: 12px; color: #64748b;">If you did not request a password reset, you can safely ignore this email.</p>
        </div>
      </div>
    `,
  });
}
