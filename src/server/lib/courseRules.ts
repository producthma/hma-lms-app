export type CourseStatusName = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type ContentKind = "VIDEO" | "DOCUMENT" | "LINK";

export function visibleInLibrary(status: CourseStatusName): boolean {
  return status === "PUBLISHED";
}

export function formatDuration(minutes: number | null): string {
  if (minutes == null || minutes === 0) {
    return "—";
  }
  return `${minutes} min`;
}

export function contentProgress(viewedIds: string[], activeIds: string[]): {
  viewed: number;
  total: number;
  progressPct: number;
} {
  const viewed = activeIds.filter((id) => viewedIds.includes(id)).length;
  const total = activeIds.length;
  return {
    viewed,
    total,
    progressPct: total === 0 ? 0 : Math.round((viewed / total) * 100),
  };
}

export function questionsForAttempt<T extends { id: string }>(questionIds: string[], questions: T[]): T[] {
  return questionIds.flatMap((id) => {
    const question = questions.find((item) => item.id === id);
    return question ? [question] : [];
  });
}

export function selfEnrollDecision(input: {
  courseStatus: CourseStatusName;
  hasActiveAssignment: boolean;
}): "create" | "open" | "rejected" {
  if (input.courseStatus !== "PUBLISHED") {
    return "rejected";
  }
  return input.hasActiveAssignment ? "open" : "create";
}

export type LibraryCourse = {
  id: string;
  title: string;
  category: string;
  skillTags: string[];
  durationMinutes: number | null;
  status: CourseStatusName;
  createdAt: string;
  formats: ContentKind[];
  kpiIds: string[];
  departmentIds: string[];
};

export function filterLibrary(
  courses: LibraryCourse[],
  filters: {
    q?: string;
    category?: string;
    skill?: string;
    format?: ContentKind;
    durationMax?: number;
    kpiId?: string;
    departmentId?: string;
    sort?: "title" | "newest" | "duration";
  },
): LibraryCourse[] {
  const query = filters.q?.trim().toLowerCase() ?? "";
  const filtered = courses.filter((course) => {
    if (!visibleInLibrary(course.status)) {
      return false;
    }
    if (query && !`${course.title} ${course.category} ${course.skillTags.join(" ")}`.toLowerCase().includes(query)) {
      return false;
    }
    if (filters.category && course.category !== filters.category) {
      return false;
    }
    if (filters.skill && !course.skillTags.some((tag) => tag.toLowerCase() === filters.skill?.toLowerCase())) {
      return false;
    }
    if (filters.format && !course.formats.includes(filters.format)) {
      return false;
    }
    if (filters.durationMax != null && (course.durationMinutes == null || course.durationMinutes > filters.durationMax)) {
      return false;
    }
    if (filters.kpiId && !course.kpiIds.includes(filters.kpiId)) {
      return false;
    }
    if (filters.departmentId && !course.departmentIds.includes(filters.departmentId)) {
      return false;
    }
    return true;
  });
  const sort = filters.sort ?? "title";
  return filtered.sort((left, right) => {
    if (sort === "newest") {
      return right.createdAt.localeCompare(left.createdAt);
    }
    if (sort === "duration") {
      return (left.durationMinutes ?? Number.MAX_SAFE_INTEGER) - (right.durationMinutes ?? Number.MAX_SAFE_INTEGER);
    }
    return left.title.localeCompare(right.title);
  });
}
