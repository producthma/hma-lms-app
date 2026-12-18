"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function AssignmentActions({
  assignmentId,
  status,
  courses,
}: {
  assignmentId: string;
  status: string;
  courses: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);

  async function send(url: string, body: unknown) {
    const response = await fetch(url, {
      method: url.endsWith(`/${assignmentId}`) ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { error?: { message: string } };
    setMessage(response.ok ? "Saved." : payload.error?.message ?? "That change was not saved.");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2 text-sm">
      <form action={(formData) => send(`/api/assignments/${assignmentId}`, { deadline: String(formData.get("deadline") || "") || null, mandatory: formData.get("mandatory") === "on" })} className="flex gap-2">
        <input className="rounded border px-2 py-1" name="deadline" type="date" aria-label="Deadline" />
        <label className="flex items-center gap-1"><input name="mandatory" type="checkbox" defaultChecked /> Mandatory</label>
        <Button type="submit" variant="outline">Save</Button>
      </form>
      <form action={(formData) => send(`/api/assignments/${assignmentId}/remove`, { reason: String(formData.get("reason") || "") })} className="flex gap-2">
        <input className="rounded border px-2 py-1" name="reason" placeholder="Reason" aria-label="Removal reason" required />
        <Button type="submit" variant="outline">Remove</Button>
      </form>
      <form action={(formData) => send(`/api/assignments/${assignmentId}/swap-course`, { newCourseId: String(formData.get("courseId") || ""), reason: "Swapped course" })} className="flex gap-2">
        <select className="rounded border px-2 py-1" name="courseId" aria-label="Replacement course">
          {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
        </select>
        <Button type="submit" variant="outline">Swap</Button>
      </form>
      {status === "FAILED" ? <Button type="button" variant="outline" onClick={() => send(`/api/assignments/${assignmentId}/reset-attempts`, {})}>Reset attempts</Button> : null}
      {message ? <p>{message}</p> : null}
    </div>
  );
}
