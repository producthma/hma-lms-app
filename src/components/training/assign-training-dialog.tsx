"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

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

type Person = { id: string; name: string; email?: string; role?: string };
type Target = "ALL_EMPLOYEES" | "ALL_MANAGERS" | "DEPARTMENT" | "INDIVIDUALS";

export function AssignTrainingDialog({
  action,
  people,
  courses,
  audience,
}: {
  action: (formData: FormData) => Promise<{ error?: string; assigned?: number; skipped?: number }>;
  people: Person[];
  courses: { id: string; title: string }[];
  audience: "admin" | "manager";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [target, setTarget] = useState<Target>(audience === "admin" ? "ALL_EMPLOYEES" : "DEPARTMENT");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<{ assigned: number; skipped: number } | null>(null);

  const employeeCount = people.filter((person) => person.role === "EMPLOYEE").length;
  const managerCount = people.filter((person) => person.role === "MANAGER").length;
  const reach =
    target === "ALL_EMPLOYEES"
      ? employeeCount
      : target === "ALL_MANAGERS"
        ? managerCount
        : target === "DEPARTMENT"
          ? people.length
          : selected.length;

  const visiblePeople = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return people;
    }
    return people.filter((person) =>
      `${person.name} ${person.email ?? ""}`.toLowerCase().includes(needle),
    );
  }, [people, query]);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    formData.set("target", target);
    for (const id of selected) {
      formData.append("userIds", id);
    }
    const outcome = await action(formData);
    setPending(false);
    if (outcome.error) {
      setError(outcome.error);
      return;
    }
    setResult({ assigned: outcome.assigned ?? 0, skipped: outcome.skipped ?? 0 });
    router.refresh();
  }

  function resetAndClose(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setError(null);
      setResult(null);
      setQuery("");
      setSelected([]);
      setTarget(audience === "admin" ? "ALL_EMPLOYEES" : "DEPARTMENT");
    }
  }

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogTrigger className={buttonVariants({ variant: "primary" })}>
        Assign training
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Assign training</DialogTitle>
        </DialogHeader>
        {result ? (
          <div className="space-y-3">
            <p>
              Assigned {result.assigned}. Skipped {result.skipped} because they already had this course.
            </p>
            <Button type="button" variant="primary" onClick={() => resetAndClose(false)}>
              Close
            </Button>
          </div>
        ) : (
          <form className="space-y-3" action={onSubmit}>
            <div className="space-y-1">
              <Label htmlFor="assign-target">Who gets this course</Label>
              <NativeSelect
                id="assign-target"
                value={target}
                onChange={(event) => setTarget(event.target.value as Target)}
              >
                {audience === "admin" ? (
                  <>
                    <option value="ALL_EMPLOYEES">All employees</option>
                    <option value="ALL_MANAGERS">All managers</option>
                    <option value="INDIVIDUALS">Individuals</option>
                  </>
                ) : (
                  <>
                    <option value="DEPARTMENT">Everyone in my department</option>
                    <option value="INDIVIDUALS">Individuals</option>
                  </>
                )}
              </NativeSelect>
            </div>
            {target === "INDIVIDUALS" ? (
              <div className="space-y-2">
                <Label htmlFor="assign-search">Search people</Label>
                <Input
                  id="assign-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Name or email"
                />
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-[18px] border p-2">
                  {visiblePeople.map((person) => (
                    <li key={person.id}>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={selected.includes(person.id)}
                          onChange={(event) => {
                            setSelected((current) =>
                              event.target.checked
                                ? [...current, person.id]
                                : current.filter((id) => id !== person.id),
                            );
                          }}
                        />
                        {person.name}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="text-sm">This assignment will reach {reach} {reach === 1 ? "person" : "people"}.</p>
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
            <Button type="submit" variant="primary" disabled={pending || reach === 0}>
              {pending ? "Assigning…" : "Assign"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
