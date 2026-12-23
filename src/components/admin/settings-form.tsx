"use client";

import { useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SettingRow = { key: string; value: unknown };

const labels: Record<string, string> = {
  passPct: "Pass mark",
  overloadWarnAt: "Overload threshold",
  defaultDeadlineDays: "Default deadline days",
  reminderDays: "Reminder days",
  timezone: "Timezone",
  syncMassDeactivationPct: "Sync safety-stop percentage",
  syncIntervalMinutes: "Sync interval minutes",
  welcomeEmailsMode: "Welcome emails mode",
  welcomeEmailsPerMinute: "Welcome emails per minute",
  maintenanceMessage: "Maintenance banner",
  featureFlags: "Feature flags",
};

export function SettingsForm({ settings }: { settings: SettingRow[] }) {
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(settings.map((row) => [row.key, formatValue(row.value)])),
  );
  const [message, setMessage] = useState("");

  async function save(key: string) {
    setMessage("");
    let value: unknown;
    try {
      value = parseValue(key, values[key] ?? "");
    } catch {
      setMessage("Feature flags must be valid JSON");
      return;
    }
    const response = await fetch(`/api/settings/${key}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value }),
    });
    const body = await response.json() as { error?: { message: string } };
    setMessage(response.ok ? `${labels[key] ?? key} saved.` : body.error?.message ?? "Could not save");
  }

  return (
    <div className="space-y-4">
      {settings.map((row) => (
        <Card key={row.key}>
          <Label htmlFor={`setting-${row.key}`}>{labels[row.key] ?? row.key}</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id={`setting-${row.key}`}
              value={values[row.key] ?? ""}
              onChange={(event) => setValues((current) => ({ ...current, [row.key]: event.target.value }))}
            />
            <Button type="button" variant="secondary" onClick={() => save(row.key)}>
              Save
            </Button>
          </div>
        </Card>
      ))}
      {message ? <p className="text-sm" role="status">{message}</p> : null}
    </div>
  );
}

function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.join(", ");
  }
  if (value && typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value ?? "");
}

function parseValue(key: string, raw: string): unknown {
  if (key === "reminderDays") {
    return raw.split(",").map((item) => Number(item.trim())).filter((item) => Number.isFinite(item));
  }
  if (key === "timezone" || key === "welcomeEmailsMode" || key === "maintenanceMessage") {
    return raw.trim();
  }
  if (key === "featureFlags") {
    return JSON.parse(raw || "{}") as unknown;
  }
  return Number(raw);
}
