"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { NativeSelect } from "@/components/shared/native-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type CourseEditorValue = {
  id: string;
  courseCode: string;
  title: string;
  description: string | null;
  category: string;
  skillTags: string[];
  durationMinutes: number | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  publishBlockers: string[];
  deletePreview?: {
    deletable: boolean;
    reason: string | null;
    counts: {
      contentItems: number;
      questions: number;
      kpiLinks: number;
      untouchedAssignments: number;
      people: number;
    };
  } | null;
};

export type CourseContentValue = {
  id: string;
  position: number;
  title: string;
  type: "VIDEO" | "DOCUMENT" | "LINK";
  url: string;
  active: boolean;
};

export type CourseQuestionValue = {
  id: string;
  questionNo: number;
  text: string;
  active: boolean;
  options: { id: string; text: string }[];
  correctOptionId: string;
  points: number;
};

export type CourseAssessmentValue = {
  type: "QUIZ" | "SUBMISSION";
  instructions: string | null;
  maxAttempts: number;
  timeLimitMinutes: number | null;
  questions: CourseQuestionValue[];
} | null;

export function CourseCreateForm({ detailBasePath = "/admin/courses" }: { detailBasePath?: string }) {
  const router = useRouter();
  const [courseCode, setCourseCode] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [duration, setDuration] = useState("");
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const response = await fetch("/api/courses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        courseCode,
        title,
        category,
        description: description || null,
        skillTags: splitTags(tags),
        durationMinutes: duration ? Number(duration) : null,
      }),
    });
    const body = (await response.json()) as { data?: { id: string }; error?: { message: string } };
    setPending(false);
    if (!response.ok || !body.data) {
      setMessage(body.error?.message ?? "Could not create the course");
      return;
    }
    router.push(`${detailBasePath}/${body.data.id}`);
    router.refresh();
  }

  return (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">Add draft course</h2>
      <form className="grid gap-3 md:grid-cols-3" onSubmit={onSubmit}>
        <Field id="course-create-code" label="Course code" value={courseCode} onChange={setCourseCode} />
        <Field id="course-create-title" label="Title" value={title} onChange={setTitle} />
        <Field id="course-create-category" label="Category" value={category} onChange={setCategory} />
        <Field id="course-create-tags" label="Tags" value={tags} onChange={setTags} required={false} />
        <Field id="course-create-duration" label="Duration minutes" value={duration} onChange={setDuration} required={false} />
        <Field id="course-create-description" label="Description" value={description} onChange={setDescription} required={false} />
        <div className="flex items-end">
          <Button type="submit" disabled={pending}>Create draft</Button>
        </div>
      </form>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </Card>
  );
}

export function CourseEditor({
  course,
  canDelete = false,
  cataloguePath = "/admin/courses",
}: {
  course: CourseEditorValue;
  canDelete?: boolean;
  cataloguePath?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(course.title);
  const [category, setCategory] = useState(course.category);
  const [tags, setTags] = useState(course.skillTags.join(", "));
  const [duration, setDuration] = useState(course.durationMinutes == null ? "" : String(course.durationMinutes));
  const [description, setDescription] = useState(course.description ?? "");
  const [message, setMessage] = useState("");
  const archived = course.status === "ARCHIVED";

  async function save(status?: CourseEditorValue["status"]) {
    setMessage("");
    const response = await fetch(`/api/courses/${course.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        category,
        description: description || null,
        skillTags: splitTags(tags),
        durationMinutes: duration ? Number(duration) : null,
        ...(status ? { status } : {}),
      }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not save the course");
      return;
    }
    setMessage(status === "PUBLISHED" ? "Course published." : status === "ARCHIVED" ? "Course archived." : status === "DRAFT" ? "Course restored to draft." : "Course saved.");
    router.refresh();
  }

  return (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">Course details</h2>
      <p className="mb-3 text-sm text-muted-foreground">Code {course.courseCode}. The code stays the same.</p>
      <form
        className="grid gap-3 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field id="course-edit-title" label="Title" value={title} onChange={setTitle} disabled={archived} />
        <Field id="course-edit-category" label="Category" value={category} onChange={setCategory} disabled={archived} />
        <Field id="course-edit-tags" label="Tags" value={tags} onChange={setTags} required={false} disabled={archived} />
        <Field id="course-edit-duration" label="Duration minutes" value={duration} onChange={setDuration} required={false} disabled={archived} />
        <Field id="course-edit-description" label="Description" value={description} onChange={setDescription} required={false} disabled={archived} />
        <div className="flex flex-wrap items-end gap-2">
          {archived ? (
            <Button type="button" onClick={() => void save("DRAFT")}>Restore to draft</Button>
          ) : (
            <>
              <Button type="submit">Save</Button>
              <Button type="button" variant="secondary" onClick={() => void save("PUBLISHED")}>Publish</Button>
              <Button type="button" variant="secondary" onClick={() => void save("ARCHIVED")}>Archive</Button>
            </>
          )}
          {canDelete ? <CourseDeleteButton course={course} cataloguePath={cataloguePath} /> : null}
        </div>
        {canDelete && course.deletePreview && !course.deletePreview.deletable ? (
          <p className="text-sm md:col-span-2">{course.deletePreview.reason}</p>
        ) : null}
      </form>
      {course.status !== "PUBLISHED" && course.publishBlockers.length > 0 ? (
        <p className="mt-2 text-sm">Publish needs: {course.publishBlockers.join(", ")}.</p>
      ) : null}
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </Card>
  );
}

export function CourseContentEditor({
  courseId,
  contents,
  locked,
}: {
  courseId: string;
  contents: CourseContentValue[];
  locked: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState<CourseContentValue["type"]>("LINK");
  const [message, setMessage] = useState("");

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch(`/api/courses/${courseId}/contents`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, url, type }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not add the content link");
      return;
    }
    setTitle("");
    setUrl("");
    setMessage("Content link added.");
    router.refresh();
  }

  async function patch(contentId: string, payload: Record<string, unknown>) {
    setMessage("");
    const response = await fetch(`/api/courses/${courseId}/contents/${contentId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not update the content link");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-3 text-sm">
        {contents.map((item) => (
          <li key={item.id} className="space-y-2 rounded-md border p-3">
            <p>
              {item.position}. {item.title} ({item.type}){item.active ? "" : " · inactive"}
            </p>
            <a className="underline" href={item.url} target="_blank" rel="noreferrer">{item.url}</a>
            {locked ? null : (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={() => void patch(item.id, { position: Math.max(1, item.position - 1) })}>
                  Move up
                </Button>
                <Button type="button" variant="secondary" onClick={() => void patch(item.id, { position: item.position + 1 })}>
                  Move down
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void patch(item.id, { active: !item.active })}
                >
                  {item.active ? "Deactivate" : "Reactivate"}
                </Button>
              </div>
            )}
            {locked ? null : (
              <ContentEditRow item={item} onSave={(payload) => void patch(item.id, payload)} />
            )}
          </li>
        ))}
      </ul>
      {locked ? null : (
        <form className="grid gap-3 md:grid-cols-3" onSubmit={add}>
          <Field id="content-title" label="Content title" value={title} onChange={setTitle} />
          <Field id="content-url" label="Link" value={url} onChange={setUrl} />
          <div className="space-y-1">
            <Label htmlFor="content-type">Type</Label>
            <NativeSelect id="content-type" value={type} onChange={(event) => setType(event.target.value as CourseContentValue["type"])}>
              <option value="LINK">Link</option>
              <option value="VIDEO">Video</option>
              <option value="DOCUMENT">Document</option>
            </NativeSelect>
          </div>
          <div className="flex items-end">
            <Button type="submit">Add link</Button>
          </div>
        </form>
      )}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}

export function CourseAssessmentEditor({
  courseId,
  assessment,
  locked,
}: {
  courseId: string;
  assessment: CourseAssessmentValue;
  locked: boolean;
}) {
  const router = useRouter();
  const [type, setType] = useState<"QUIZ" | "SUBMISSION">(assessment?.type ?? "QUIZ");
  const [instructions, setInstructions] = useState(assessment?.instructions ?? "");
  const [maxAttempts, setMaxAttempts] = useState(String(assessment?.maxAttempts ?? 3));
  const [timeLimit, setTimeLimit] = useState(assessment?.timeLimitMinutes == null ? "" : String(assessment.timeLimitMinutes));
  const [message, setMessage] = useState("");

  async function saveAssessment(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch(`/api/courses/${courseId}/assessment`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type,
        instructions: instructions || null,
        maxAttempts: Number(maxAttempts),
        timeLimitMinutes: timeLimit ? Number(timeLimit) : null,
      }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not save the assessment");
      return;
    }
    setMessage("Assessment saved.");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {locked ? null : (
        <form className="grid gap-3 md:grid-cols-2" onSubmit={saveAssessment}>
          <div className="space-y-1">
            <Label htmlFor="assessment-type">Assessment type</Label>
            <NativeSelect id="assessment-type" value={type} onChange={(event) => setType(event.target.value as "QUIZ" | "SUBMISSION")}>
              <option value="QUIZ">Quiz</option>
              <option value="SUBMISSION">Submission</option>
            </NativeSelect>
          </div>
          <Field id="assessment-attempts" label="Max attempts" value={maxAttempts} onChange={setMaxAttempts} />
          <Field id="assessment-limit" label="Time limit minutes" value={timeLimit} onChange={setTimeLimit} required={false} />
          <Field id="assessment-instructions" label="Instructions" value={instructions} onChange={setInstructions} required={false} />
          <div className="flex items-end">
            <Button type="submit">Save assessment</Button>
          </div>
        </form>
      )}
      {type === "QUIZ" || assessment?.type === "QUIZ" ? (
        <QuestionList courseId={courseId} questions={assessment?.questions ?? []} locked={locked} />
      ) : (
        <p className="text-sm">A submission assessment does not use quiz questions.</p>
      )}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}

function QuestionList({
  courseId,
  questions,
  locked,
}: {
  courseId: string;
  questions: CourseQuestionValue[];
  locked: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [optionA, setOptionA] = useState("");
  const [optionB, setOptionB] = useState("");
  const [correct, setCorrect] = useState("a");
  const [message, setMessage] = useState("");

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch(`/api/courses/${courseId}/questions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text,
        options: [
          { id: "a", text: optionA },
          { id: "b", text: optionB },
        ],
        correctOptionId: correct,
      }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not add the question");
      return;
    }
    setText("");
    setOptionA("");
    setOptionB("");
    setMessage("Question added.");
    router.refresh();
  }

  async function deactivate(questionId: string) {
    const response = await fetch(`/api/courses/${courseId}/questions/${questionId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ active: false }),
    });
    if (response.ok) {
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-3 text-sm">
        {questions.map((question) => (
          <li key={question.id}>
            <p>
              {question.questionNo}. {question.text}
              {question.active ? "" : " (inactive)"}
            </p>
            <ul className="list-disc pl-5">
              {question.options.map((option) => (
                <li key={option.id}>
                  {option.id}. {option.text}
                  {option.id === question.correctOptionId ? " (correct)" : ""}
                </li>
              ))}
            </ul>
            {locked || !question.active ? null : (
              <Button type="button" variant="secondary" onClick={() => void deactivate(question.id)}>
                Deactivate question
              </Button>
            )}
            {locked || !question.active ? null : (
              <QuestionEditRow courseId={courseId} question={question} />
            )}
          </li>
        ))}
      </ul>
      {locked ? null : (
        <form className="grid gap-3 md:grid-cols-2" onSubmit={add}>
          <Field id="question-text" label="Question" value={text} onChange={setText} />
          <Field id="question-a" label="Option A" value={optionA} onChange={setOptionA} />
          <Field id="question-b" label="Option B" value={optionB} onChange={setOptionB} />
          <div className="space-y-1">
            <Label htmlFor="question-correct">Correct option</Label>
            <NativeSelect id="question-correct" value={correct} onChange={(event) => setCorrect(event.target.value)}>
              <option value="a">A</option>
              <option value="b">B</option>
            </NativeSelect>
          </div>
          <div className="flex items-end">
            <Button type="submit">Add question</Button>
          </div>
        </form>
      )}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}

function ContentEditRow({
  item,
  onSave,
}: {
  item: CourseContentValue;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [url, setUrl] = useState(item.url);
  return (
    <form
      className="grid gap-2 md:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ title, url });
      }}
    >
      <Field id={`content-title-${item.id}`} label="Title" value={title} onChange={setTitle} />
      <Field id={`content-url-${item.id}`} label="Link" value={url} onChange={setUrl} />
      <div className="flex items-end">
        <Button type="submit" variant="secondary">Save link</Button>
      </div>
    </form>
  );
}

function QuestionEditRow({ courseId, question }: { courseId: string; question: CourseQuestionValue }) {
  const router = useRouter();
  const [text, setText] = useState(question.text);
  const [message, setMessage] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/courses/${courseId}/questions/${question.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not save the question");
      return;
    }
    router.refresh();
  }
  return (
    <form className="mt-2 grid gap-2 md:grid-cols-2" onSubmit={save}>
      <Field id={`question-edit-${question.id}`} label="Edit question" value={text} onChange={setText} />
      <div className="flex items-end">
        <Button type="submit" variant="secondary">Save question</Button>
      </div>
      {message ? <p className="text-sm">{message}</p> : null}
    </form>
  );
}

function CourseDeleteButton({
  course,
  cataloguePath,
}: {
  course: CourseEditorValue;
  cataloguePath: string;
}) {
  const router = useRouter();
  const preview = course.deletePreview;
  const deletable = Boolean(preview?.deletable);
  const [open, setOpen] = useState(false);
  const [typedCode, setTypedCode] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const counts = preview?.counts;

  async function confirmDelete() {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/courses/${course.id}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ courseCode: typedCode }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not delete the course");
      return;
    }
    setOpen(false);
    router.push(cataloguePath);
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        disabled={!deletable}
        title={deletable ? "Delete this course permanently" : preview?.reason ?? "This course cannot be deleted"}
        onClick={() => {
          setTypedCode("");
          setMessage("");
          setOpen(true);
        }}
      >
        Delete
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {course.courseCode} permanently?</DialogTitle>
            <DialogDescription>
              This removes the course and cannot be undone. Type the course code to confirm.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>{counts?.contentItems ?? 0} content {(counts?.contentItems ?? 0) === 1 ? "item" : "items"}</li>
            <li>{counts?.questions ?? 0} quiz {(counts?.questions ?? 0) === 1 ? "question" : "questions"}</li>
            <li>{counts?.kpiLinks ?? 0} KPI {(counts?.kpiLinks ?? 0) === 1 ? "link" : "links"}</li>
            <li>
              {counts?.untouchedAssignments ?? 0} untouched{" "}
              {(counts?.untouchedAssignments ?? 0) === 1 ? "assignment" : "assignments"} belonging to{" "}
              {counts?.people ?? 0} {(counts?.people ?? 0) === 1 ? "person" : "people"}
            </li>
          </ul>
          <div className="space-y-1">
            <Label htmlFor="course-delete-code">Course code</Label>
            <Input
              id="course-delete-code"
              value={typedCode}
              onChange={(event) => setTypedCode(event.target.value)}
              autoComplete="off"
            />
          </div>
          {message ? (
            <p className="text-sm" role="alert">
              {message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending || typedCode.trim() !== course.courseCode}
              onClick={() => void confirmDelete()}
            >
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  required = true,
  disabled = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} required={required} disabled={disabled} />
    </div>
  );
}

function splitTags(value: string): string[] {
  return value.split(",").map((tag) => tag.trim()).filter(Boolean);
}
