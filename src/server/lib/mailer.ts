import nodemailer from "nodemailer";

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

function smtpMailer(env: MailEnv): Mailer {
  const port = Number(env.SMTP_PORT || "587");
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    auth: env.SMTP_USER
      ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
      : undefined,
  });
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

export const mailer = createMailer();
