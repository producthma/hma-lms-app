const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "to",
  "for",
  "in",
  "on",
  "with",
  "by",
  "at",
  "from",
  "is",
  "as",
]);

export type MatchableCourse = {
  id: string;
  courseCode: string;
  title: string;
  description: string | null;
  category: string;
  skillTags: string[];
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};

export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && !STOP_WORDS.has(word));
}

export function keywordScore(kpiText: string, course: MatchableCourse): number {
  const kpiWords = new Set(wordsOf(kpiText));
  if (kpiWords.size === 0) {
    return 0;
  }
  const courseWords = new Set(wordsOf([course.title, course.category, course.skillTags.join(" ")].join(" ")));
  let score = 0;
  for (const word of kpiWords) {
    if (courseWords.has(word)) {
      score += 1;
    }
  }
  return score;
}

export function pickLibraryMatch(
  kpiName: string,
  kpiDescription: string | null,
  courses: MatchableCourse[],
  heldCourseIds: string[],
): MatchableCourse | null {
  const held = new Set(heldCourseIds);
  const kpiText = `${kpiName} ${kpiDescription ?? ""}`;
  const ranked = courses
    .filter((course) => course.status === "PUBLISHED" && !held.has(course.id))
    .map((course) => ({ course, score: keywordScore(kpiText, course) }))
    .filter((row) => row.score > 0)
    .sort((left, right) => right.score - left.score || left.course.courseCode.localeCompare(right.course.courseCode));
  return ranked[0]?.course ?? null;
}

export function orderLinkedCourses<T extends { courseCode: string; title: string }>(courses: T[]): T[] {
  return [...courses].sort(
    (left, right) => left.courseCode.localeCompare(right.courseCode) || left.title.localeCompare(right.title),
  );
}
