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

function smtpMailer(env: NodeJS.ProcessEnv): Mailer {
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

export function createMailer(env: NodeJS.ProcessEnv = process.env): Mailer {
  if (env.APP_ENV === "production") {
    if (!env.SMTP_HOST) {
      return {
        async send() {
          throw new Error("SMTP is not configured");
        },
      };
    }
    return smtpMailer(env);
  }
  return consoleMailer;
}

export const mailer = createMailer();
