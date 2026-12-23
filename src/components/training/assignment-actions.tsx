"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { NativeSelect } from "@/components/shared/native-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function AssignmentActions({
  assignmentId,
  status,
  courses,
  deadline,
  mandatory,
  employeeName,
  courseTitle,
}: {
  assignmentId: string;
  status: string;
  courses: { id: string; title: string }[];
  deadline: string | null;
  mandatory: boolean;
  employeeName: string;
  courseTitle: string;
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
    <Sheet>
      <SheetTrigger className={buttonVariants({ variant: "secondary", size: "sm" })}>
        Manage
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Manage assignment</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 overflow-y-auto px-4 pb-4">
          <p className="text-sm text-muted-foreground">
            {employeeName} · {courseTitle}
          </p>
          <form
            className="space-y-3"
            action={(formData) =>
              send(`/api/assignments/${assignmentId}`, {
                deadline: String(formData.get("deadline") || "") || null,
                mandatory: formData.get("mandatory") === "on",
              })
            }
          >
            <div className="space-y-1">
              <Label htmlFor={`deadline-${assignmentId}`}>Due date</Label>
              <Input
                id={`deadline-${assignmentId}`}
                name="deadline"
                type="date"
                defaultValue={deadline ?? ""}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input name="mandatory" type="checkbox" defaultChecked={mandatory} />
              Mandatory
            </label>
            <Button type="submit" variant="primary">Save</Button>
          </form>
          <form
            className="space-y-3"
            action={(formData) =>
              send(`/api/assignments/${assignmentId}/remove`, {
                reason: String(formData.get("reason") || ""),
              })
            }
          >
            <div className="space-y-1">
              <Label htmlFor={`reason-${assignmentId}`}>Reason</Label>
              <Input
                id={`reason-${assignmentId}`}
                name="reason"
                placeholder="Reason"
                required
              />
            </div>
            <Button type="submit" variant="secondary">Remove</Button>
          </form>
          <form
            className="space-y-3"
            action={(formData) =>
              send(`/api/assignments/${assignmentId}/swap-course`, {
                newCourseId: String(formData.get("courseId") || ""),
                reason: "Swapped course",
              })
            }
          >
            <div className="space-y-1">
              <Label htmlFor={`swap-${assignmentId}`}>Swap course</Label>
              <NativeSelect id={`swap-${assignmentId}`} name="courseId" aria-label="Replacement course">
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>{course.title}</option>
                ))}
              </NativeSelect>
            </div>
            <Button type="submit" variant="secondary">Swap</Button>
          </form>
          {status === "FAILED" ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => send(`/api/assignments/${assignmentId}/reset-attempts`, {})}
            >
              Reset attempts
            </Button>
          ) : null}
          {message ? <p role="status">{message}</p> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
