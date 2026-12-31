import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

const consoleMailer: Mailer = {
  async send(message) {
    console.info(
      `[mail] to=${message.to} subject=${message.subject}\n${message.text}`,
    );
  },
};

export function smtpPort(env: MailEnv): number {
  const parsed = Number(env.SMTP_PORT || "587");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 587;
}

/** Port 465 uses implicit TLS. Other ports, including 587, use STARTTLS. */
export function smtpTransportOptions(env: MailEnv): SMTPTransport.Options {
  const port = smtpPort(env);
  const secure = port === 465;
  return {
    host: env.SMTP_HOST,
    port,
    secure,
    requireTLS: !secure,
    auth: env.SMTP_USER
      ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
      : undefined,
  };
}

function smtpMailer(env: MailEnv): Mailer {
  const transport = nodemailer.createTransport(smtpTransportOptions(env));
  return {
    async send(message) {
      await transport.sendMail({
        from: env.SMTP_FROM,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      });
    },
  };
}

type MailEnv = Record<string, string | undefined>;

export function createMailer(env: MailEnv = process.env): Mailer {
  const inner = env.APP_ENV === "production" && env.SMTP_HOST
    ? smtpMailer(env)
    : env.APP_ENV === "production"
      ? {
          async send() {
            throw new Error("SMTP is not configured");
          },
        }
      : consoleMailer;
  return {
    async send(message) {
      if (!canSendEmail(message.to, env)) {
        console.info(`[mail] skipped ${message.to} outside the allow-list`);
        return;
      }
      await inner.send(message);
    },
  };
}

/**
 * Admin test sends use SMTP in every environment when SMTP_HOST is set.
 * They skip the staging allow-list so the typed address can receive the message.
 */
export function createTestMailer(env: MailEnv = process.env): Mailer {
  if (!env.SMTP_HOST) {
    return {
      async send() {
        throw new Error("SMTP is not configured");
      },
    };
  }
  return smtpMailer(env);
}

export function canSendEmail(to: string, env: MailEnv = process.env): boolean {
  if (env.APP_ENV === "production") {
    return true;
  }
  const allow = (env.EMAIL_ALLOWLIST ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (allow.length === 0) {
    return env.APP_ENV !== "staging";
  }
  return allow.includes(to.trim().toLowerCase());
}

export function sanitizeMailError(
  error: unknown,
  env: MailEnv = process.env,
): string {
  const raw = error instanceof Error ? error.message : "Email failed";
  let message = raw.trim() || "Email failed";
  for (const secret of [env.SMTP_PASS, env.SMTP_USER]) {
    if (secret) {
      message = message.split(secret).join("[redacted]");
    }
  }
  return message;
}

export const mailer = createMailer();
