export type EmbedTarget = { kind: "youtube" | "drive"; src: string };

export function embedTarget(url: string): EmbedTarget | null {
  const youtube = youtubeId(url);
  if (youtube) {
    return { kind: "youtube", src: `https://www.youtube.com/embed/${youtube}` };
  }
  const drive = driveId(url);
  if (drive) {
    return { kind: "drive", src: `https://drive.google.com/file/d/${drive}/preview` };
  }
  return null;
}

function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      return parsed.pathname.split("/").filter(Boolean)[0] ?? null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname === "/watch") {
        return parsed.searchParams.get("v");
      }
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts[0] === "embed" || parts[0] === "shorts") {
        return parts[1] ?? null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function driveId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host !== "drive.google.com") {
      return null;
    }
    const file = parsed.pathname.match(/\/file\/d\/([^/]+)/);
    if (file) {
      return file[1];
    }
    return parsed.searchParams.get("id");
  } catch {
    return null;
  }
}
