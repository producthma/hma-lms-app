function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function passwordEmail(input: {
  name: string;
  link: string;
  purpose: "RESET" | "WELCOME";
}): { subject: string; text: string; html: string } {
  const subject =
    input.purpose === "WELCOME" ? "Set your password" : "Reset your password";
  const intro =
    input.purpose === "WELCOME"
      ? "An administrator invited you to the KPI-Linked Training & Performance Tool."
      : "We received a request to reset your password.";
  const expiry =
    input.purpose === "WELCOME"
      ? "This link is valid for 7 days."
      : "This link expires in 60 minutes.";
  const text = [
    `Hello ${input.name},`,
    "",
    intro,
    expiry,
    input.link,
    "",
    "If you were not expecting this, you can ignore this email.",
  ].join("\n");
  const html = [
    "<p>Hello ",
    escapeHtml(input.name),
    ",</p>",
    `<p>${escapeHtml(intro)}</p>`,
    `<p>${escapeHtml(expiry)}</p>`,
    `<p><a href="${escapeHtml(input.link)}">${escapeHtml(input.link)}</a></p>`,
    "<p>If you were not expecting this, you can ignore this email.</p>",
  ].join("");
  return { subject, text, html };
}
