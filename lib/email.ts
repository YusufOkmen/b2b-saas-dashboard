import { Resend } from "resend";
import { formatDateTime } from "@/lib/utils";

export interface SendEmailResult {
  sent: boolean;
  id?: string;
  skippedReason?: string;
}

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || apiKey.startsWith("re_xxxx")) {
    console.warn("[Email] RESEND_API_KEY is missing or is a placeholder. Value:", apiKey ?? "(undefined)");
    return null;
  }
  return new Resend(apiKey);
}

/**
 * Send a transactional email via Resend.
 * Skips gracefully when Resend is not configured (e.g. local dev).
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<SendEmailResult> {
  const from = process.env.EMAIL_FROM ?? "AppointFlow <onboarding@resend.dev>";
  const resend = getResendClient();

  if (!resend) {
    console.warn("[Email] Resend not configured — message not sent:", {
      to: params.to,
      subject: params.subject,
    });
    return { sent: false, skippedReason: "Resend not configured" };
  }

  const { data, error } = await resend.emails.send({
    from,
    to: params.to,
    subject: params.subject,
    html: params.html,
  });

  if (error) {
    throw new Error(error.message);
  }

  return { sent: true, id: data?.id };
}

export function buildAppointmentConfirmedEmail(params: {
  customerName: string;
  tenantName: string;
  serviceTitle: string;
  startTime: Date;
}): { subject: string; html: string } {
  const { customerName, tenantName, serviceTitle, startTime } = params;
  const when = formatDateTime(startTime);

  const subject = `Your appointment at ${tenantName} is confirmed`;

  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #111;">
      <h2 style="color: #2563eb;">Appointment Confirmed</h2>
      <p>Hi ${escapeHtml(customerName)},</p>
      <p>Your appointment has been confirmed. Here are the details:</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr>
          <td style="padding: 8px 0; color: #666;">Business</td>
          <td style="padding: 8px 0; font-weight: 600;">${escapeHtml(tenantName)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #666;">Service</td>
          <td style="padding: 8px 0; font-weight: 600;">${escapeHtml(serviceTitle)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #666;">Date &amp; Time</td>
          <td style="padding: 8px 0; font-weight: 600;">${escapeHtml(when)}</td>
        </tr>
      </table>
      <p style="color: #666; font-size: 14px;">If you need to make changes, please contact ${escapeHtml(tenantName)} directly.</p>
      <p style="color: #999; font-size: 12px; margin-top: 32px;">Sent by AppointFlow</p>
    </div>
  `;

  return { subject, html };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
