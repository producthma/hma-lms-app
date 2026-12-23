"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { NativeSelect } from "@/components/shared/native-select";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AssignTrainingDialog({
  action,
  people,
  courses,
}: {
  action: (formData: FormData) => Promise<{ error?: string }>;
  people: { id: string; name: string }[];
  courses: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    const result = await action(formData);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={buttonVariants({ variant: "primary" })}>
        Assign training
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Assign training</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" action={onSubmit}>
          <div className="space-y-1">
            <Label htmlFor="assign-employee">Employee</Label>
            <NativeSelect id="assign-employee" name="userId" required>
              {people.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="assign-course">Course</Label>
            <NativeSelect id="assign-course" name="courseId" required>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>{course.title}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="assign-deadline">Due date</Label>
            <Input id="assign-deadline" name="deadline" type="date" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input name="mandatory" type="checkbox" defaultChecked />
            Mandatory
          </label>
          {error ? <p role="alert" className="text-sm text-danger-fg">{error}</p> : null}
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Assigning…" : "Assign"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
