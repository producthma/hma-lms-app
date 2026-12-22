export type ReleaseNote = {
  version: string;
  notes: string[];
};

export const releaseNotes: ReleaseNote[] = [
  {
    version: "1.0.0",
    notes: [
      "Training is assigned from KPI results synced from the Google Sheet.",
      "Admins can export reports, review the audit log, and change settings.",
      "The app shows the running version and a What's new note after each release.",
    ],
  },
];

export function notesNewerThan(lastSeenVersion: string | null, current = appVersion()): ReleaseNote[] {
  return releaseNotes.filter((note) => note.version === current && note.version !== lastSeenVersion);
}

export function appVersion(): string {
  return process.env.APP_VERSION?.trim() || "1.0.0";
}
