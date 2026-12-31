function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function testEmailMessage(input: {
  environment: string;
  from: string;
  sentAt: string;
}): { subject: string; text: string; html: string } {
  const subject = "HMA training test email";
  const lines = [
    "This is a test email from the KPI-Linked Training & Performance Tool.",
    `Environment: ${input.environment}`,
    `Sender: ${input.from}`,
    `Time: ${input.sentAt}`,
  ];
  const text = lines.join("\n");
  const html = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
  return { subject, text, html };
}

export function formatMailTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).format(now);
}
