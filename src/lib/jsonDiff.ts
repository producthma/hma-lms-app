export type DiffRow = {
  path: string;
  before: string;
  after: string;
};

export function jsonDiff(before: unknown, after: unknown, path = ""): DiffRow[] {
  if (isPlainObject(before) || isPlainObject(after)) {
    const left = isPlainObject(before) ? before : {};
    const right = isPlainObject(after) ? after : {};
    const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
    return keys.flatMap((key) => jsonDiff(left[key], right[key], path ? `${path}.${key}` : key));
  }
  const beforeText = stringify(before);
  const afterText = stringify(after);
  if (beforeText === afterText) {
    return [];
  }
  return [{ path: path || "(value)", before: beforeText, after: afterText }];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringify(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  return typeof value === "string" ? value : JSON.stringify(value);
}
