import { describe, expect, it } from "vitest";

import { statusLabel } from "@/components/shared/status-badge";
import { parseListView, uiTokens } from "@/lib/ui-tokens";

describe("ui foundation tokens", () => {
  it("keeps one h1 style with normal tracking", () => {
    expect(uiTokens.h1).toContain("text-3xl");
    expect(uiTokens.h1).toContain("font-semibold");
    expect(uiTokens.h1).toContain("font-heading");
    expect(uiTokens.h1).toContain("tracking-normal");
    expect(uiTokens.h1).not.toContain("tracking-tight");
  });

  it("uses the shared page spacing and card radius", () => {
    expect(uiTokens.page).toBe("space-y-6");
    expect(uiTokens.radius).toBe("rounded-[18px]");
    expect(uiTokens.cardPadding).toBe("p-5");
  });

  it("parses only table and cards views", () => {
    expect(parseListView("table")).toBe("table");
    expect(parseListView("cards")).toBe("cards");
    expect(parseListView("grid")).toBeNull();
  });

  it("labels assignment statuses in words", () => {
    expect(statusLabel("IN_PROGRESS")).toBe("In progress");
    expect(statusLabel("PENDING_REVIEW")).toBe("Pending review");
    expect(statusLabel("OVERDUE")).toBe("Overdue");
    expect(statusLabel("ON_TRACK")).toBe("On track");
    expect(statusLabel("AT_RISK")).toBe("At risk");
    expect(statusLabel("CRITICAL")).toBe("Critical");
  });
});
