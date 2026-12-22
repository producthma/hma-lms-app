"use client";

import { useState } from "react";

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
};

export function SettingsForm({ settings }: { settings: SettingRow[] }) {
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(settings.map((row) => [row.key, formatValue(row.value)])),
  );
  const [message, setMessage] = useState("");

  async function save(key: string) {
    setMessage("");
    const response = await fetch(`/api/settings/${key}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: parseValue(key, values[key] ?? "") }),
    });
    const body = await response.json() as { error?: { message: string } };
    setMessage(response.ok ? `${labels[key] ?? key} saved.` : body.error?.message ?? "Could not save");
  }

  return (
    <div className="space-y-4">
      {settings.map((row) => (
        <label key={row.key} className="block text-sm">
          {labels[row.key] ?? row.key}
          <div className="mt-1 flex gap-2">
            <input
              className="w-full rounded-md border px-2 py-1"
              value={values[row.key] ?? ""}
              onChange={(event) => setValues((current) => ({ ...current, [row.key]: event.target.value }))}
            />
            <button className="rounded-md border px-3 py-1" type="button" onClick={() => save(row.key)}>Save</button>
          </div>
        </label>
      ))}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}

function formatValue(value: unknown): string {
  return Array.isArray(value) ? value.join(", ") : String(value ?? "");
}

function parseValue(key: string, raw: string): unknown {
  if (key === "reminderDays") {
    return raw.split(",").map((item) => Number(item.trim())).filter((item) => Number.isFinite(item));
  }
  if (key === "timezone" || key === "welcomeEmailsMode") {
    return raw.trim();
  }
  return Number(raw);
}
