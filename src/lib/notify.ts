import 'server-only';
import nodemailer from 'nodemailer';

/** Schickt eine Benachrichtigung, falls SMTP konfiguriert ist – sonst nur Log-Ausgabe. */
export async function notifyAdmin(subject: string, text: string): Promise<void> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, NOTIFY_FROM, NOTIFY_TO } = process.env;
  if (!SMTP_HOST || !NOTIFY_TO) {
    console.info(`[notify] ${subject}`);
    return;
  }
  try {
    const transport = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: Number(SMTP_PORT) === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    });
    await transport.sendMail({ from: NOTIFY_FROM || SMTP_USER, to: NOTIFY_TO, subject, text });
  } catch (err) {
    console.error('[notify] Versand fehlgeschlagen', err);
  }
}
