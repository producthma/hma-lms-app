import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer as createNetServer, type AddressInfo, type Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { TLSSocket, createServer as createTlsServer } from "node:tls";

import nodemailer from "nodemailer";
import { afterEach, describe, expect, it } from "vitest";

import {
  canSendEmail,
  createMailer,
  createTestMailer,
  sanitizeMailError,
  smtpTransportOptions,
} from "@/server/lib/mailer";
import { testEmailMessage } from "@/server/lib/emailTemplates/testEmail";

const servers: Array<{ close: () => Promise<void> }> = [];

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) {
      await server.close();
    }
  }
});

describe("SMTP transport", () => {
  it("uses implicit TLS on port 465", () => {
    expect(smtpTransportOptions({ SMTP_HOST: "smtp.resend.com", SMTP_PORT: "465" })).toMatchObject({
      host: "smtp.resend.com",
      port: 465,
      secure: true,
      requireTLS: false,
    });
  });

  it("uses STARTTLS on port 587", () => {
    expect(smtpTransportOptions({ SMTP_HOST: "smtp.resend.com", SMTP_PORT: "587" })).toMatchObject({
      host: "smtp.resend.com",
      port: 587,
      secure: false,
      requireTLS: true,
    });
  });

  it("sends through a local TLS server on port 465", async () => {
    const received = await sendThroughLocalSmtp(465);
    expect(received.implicitTls).toBe(true);
    expect(received.startTls).toBe(false);
    expect(received.data).toContain("Environment: staging");
    expect(received.data).toContain("Sender: HMA Training <noreply@example.com>");
  });

  it("sends through a local STARTTLS server on port 587", async () => {
    const received = await sendThroughLocalSmtp(587);
    expect(received.implicitTls).toBe(false);
    expect(received.startTls).toBe(true);
    expect(received.data).toContain("HMA training test email");
  });
});

describe("staging suppression", () => {
  it("keeps ordinary staging mail on the allow-list", () => {
    expect(canSendEmail("person@example.com", { APP_ENV: "staging" })).toBe(false);
    expect(canSendEmail("qa@example.com", { APP_ENV: "staging", EMAIL_ALLOWLIST: "qa@example.com" })).toBe(true);
  });

  it("lets the admin test mailer run in staging when SMTP is unset by failing closed", async () => {
    const mailer = createTestMailer({ APP_ENV: "staging" });
    await expect(
      mailer.send({
        to: "qa@example.com",
        subject: "HMA training test email",
        text: "test",
        html: "<p>test</p>",
      }),
    ).rejects.toThrow("SMTP is not configured");
  });

  it("still skips ordinary staging mail in the shared mailer", async () => {
    const mailer = createMailer({ APP_ENV: "staging" });
    await expect(
      mailer.send({
        to: "person@example.com",
        subject: "Welcome",
        text: "hello",
        html: "<p>hello</p>",
      }),
    ).resolves.toBeUndefined();
  });
});

describe("mail errors", () => {
  it("strips the SMTP password from provider text", () => {
    expect(
      sanitizeMailError(new Error("Invalid login for secret-pass"), {
        SMTP_PASS: "secret-pass",
        SMTP_USER: "resend",
      }),
    ).toBe("Invalid login for [redacted]");
  });
});

async function sendThroughLocalSmtp(portKind: 465 | 587): Promise<{
  implicitTls: boolean;
  startTls: boolean;
  data: string;
}> {
  const certs = localCerts();
  const received = { implicitTls: portKind === 465, startTls: false, data: "" };
  const server =
    portKind === 465
      ? createTlsServer({ key: certs.key, cert: certs.cert }, (socket) => {
          speakSmtp(socket, received, true);
        })
      : createNetServer((socket) => {
          speakSmtp(socket, received, false, certs);
        });
  await listen(server);
  servers.push({
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  });
  const address = server.address() as AddressInfo;
  const env = {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(portKind),
    SMTP_FROM: "HMA Training <noreply@example.com>",
  };
  const transport = nodemailer.createTransport({
    ...smtpTransportOptions(env),
    port: address.port,
    tls: { rejectUnauthorized: false },
  });
  const message = testEmailMessage({
    environment: "staging",
    from: env.SMTP_FROM,
    sentAt: "31 Dec 2026, 11:14:00 IST",
  });
  await transport.sendMail({
    from: env.SMTP_FROM,
    to: "qa@example.com",
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
  return received;
}

function speakSmtp(
  socket: Socket,
  received: { startTls: boolean; data: string },
  alreadySecure: boolean,
  certs?: { key: Buffer; cert: Buffer },
): void {
  let active: Socket = socket;
  let buffer = "";
  let dataMode = false;
  const write = (line: string) => {
    active.write(`${line}\r\n`);
  };
  const attach = (next: Socket) => {
    active = next;
    next.on("data", onData);
  };
  const onData = (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    while (true) {
      if (dataMode) {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end === -1) {
          return;
        }
        received.data += buffer.slice(0, end);
        buffer = buffer.slice(end + 5);
        dataMode = false;
        write("250 OK");
        continue;
      }
      const lineEnd = buffer.indexOf("\r\n");
      if (lineEnd === -1) {
        return;
      }
      const line = buffer.slice(0, lineEnd);
      buffer = buffer.slice(lineEnd + 2);
      const command = line.split(" ")[0]?.toUpperCase() ?? "";
      if (command === "EHLO" || command === "HELO") {
        if (!alreadySecure && !received.startTls) {
          active.write("250-localhost\r\n250-STARTTLS\r\n250 AUTH LOGIN\r\n");
        } else {
          active.write("250-localhost\r\n250 AUTH LOGIN\r\n");
        }
        continue;
      }
      if (command === "STARTTLS" && certs) {
        write("220 Ready to start TLS");
        received.startTls = true;
        active.removeListener("data", onData);
        const secure = new TLSSocket(active, { isServer: true, key: certs.key, cert: certs.cert });
        buffer = "";
        attach(secure);
        return;
      }
      if (command === "AUTH") {
        write("235 Authentication successful");
        continue;
      }
      if (command === "MAIL" || command === "RCPT") {
        write("250 OK");
        continue;
      }
      if (command === "DATA") {
        dataMode = true;
        write("354 End data with <CR><LF>.<CR><LF>");
        continue;
      }
      if (command === "QUIT") {
        write("221 Bye");
        active.end();
        return;
      }
      write("250 OK");
    }
  };
  write("220 localhost ESMTP");
  attach(socket);
}

function listen(server: { listen: (port: number, host: string, cb: () => void) => void }): Promise<void> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
}

function localCerts(): { key: Buffer; cert: Buffer } {
  const dir = mkdtempSync(path.join(tmpdir(), "hma-smtp-"));
  const keyPath = path.join(dir, "key.pem");
  const certPath = path.join(dir, "cert.pem");
  execFileSync("openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-keyout",
    keyPath,
    "-out",
    certPath,
    "-days",
    "1",
    "-nodes",
    "-subj",
    "/CN=localhost",
  ]);
  return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
}
