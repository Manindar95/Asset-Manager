import nodemailer from 'nodemailer';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isEmailConfigured(): boolean {
  const smtpUser = (process.env.SMTP_USER ?? '').trim();
  const smtpPass = (process.env.SMTP_PASS ?? '').trim();
  return smtpUser.length > 0 && smtpPass.length > 0;
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
}): Promise<void> {
  const { to, resetUrl } = params;
  const subject = 'Nidhi Kanakku — Reset your password';
  const text = [
    'Use the one-time link below to create a new password for Nidhi Kanakku.',
    'This link expires in 24 hours and can only be used once.',
    '',
    resetUrl,
    '',
    'If you did not request this, you can ignore this email.',
  ].join('\n');

  const safeUrl = escapeHtml(resetUrl);
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; max-width: 480px; margin: 0 auto; padding: 24px;">
      <h2 style="font-size: 18px; margin: 0 0 12px;">Reset your Nidhi Kanakku password</h2>
      <p style="font-size: 14px; color: #475569; line-height: 1.5; margin: 0 0 20px;">
        Click the button below to open the Create Password page. This link is valid for one use and expires in 24 hours.
      </p>
      <a href="${safeUrl}" style="display: inline-block; background: #047857; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 10px 18px; border-radius: 8px;">
        Reset Password
      </a>
      <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin: 20px 0 0; word-break: break-all;">
        Or copy this link: ${safeUrl}
      </p>
    </div>
  `;

  const smtpUser = (process.env.SMTP_USER ?? '').trim();
  const smtpPass = (process.env.SMTP_PASS ?? '').trim();
  if (!smtpUser || !smtpPass) {
    throw new Error('SMTP email delivery is not configured.');
  }

  const defaultHost = smtpUser.toLowerCase().endsWith('@gmail.com')
    ? 'smtp.gmail.com'
    : '';
  const smtpHost = (process.env.SMTP_HOST ?? '').trim() || defaultHost;
  if (!smtpHost) {
    throw new Error('SMTP_HOST is required when using a non-Gmail SMTP address.');
  }

  const smtpPort = Number(process.env.SMTP_PORT) || 465;
  const smtpFrom = (process.env.SMTP_FROM ?? '').trim() || smtpUser;

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  await transporter.sendMail({
    from: smtpFrom,
    to,
    subject,
    text,
    html,
  });
}
