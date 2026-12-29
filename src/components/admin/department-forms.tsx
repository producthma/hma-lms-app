"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { NativeSelect } from "@/components/shared/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type DepartmentEditorRow = {
  id: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  headId: string | null;
};

export type HeadOption = {
  id: string;
  name: string;
  departmentId: string | null;
};

export function DepartmentCreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const response = await fetch("/api/departments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not create the department");
      return;
    }
    setName("");
    setMessage("Department created. Add an active manager, then set the head.");
    router.refresh();
  }

  return (
    <Card>
      <form className="grid gap-3 md:grid-cols-[1fr_auto]" onSubmit={onSubmit}>
        <div className="space-y-1">
          <Label htmlFor="department-name">New department</Label>
          <Input
            id="department-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="primary" disabled={pending}>
            Create department
          </Button>
        </div>
      </form>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </Card>
  );
}

export function DepartmentEditor({
  department,
  heads,
}: {
  department: DepartmentEditorRow;
  heads: HeadOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState(department.name);
  const [managerId, setManagerId] = useState(department.headId ?? "");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const options = heads.filter((head) => head.departmentId === department.id);

  async function save(status?: "ACTIVE" | "ARCHIVED") {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/departments/${department.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        managerId: status === "ARCHIVED" ? null : managerId || null,
        ...(status ? { status } : {}),
      }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not save the department");
      return;
    }
    setMessage(status === "ARCHIVED" ? "Department archived." : "Department saved.");
    router.refresh();
  }

  return (
    <Card>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor={`dept-name-${department.id}`}>Name</Label>
          <Input
            id={`dept-name-${department.id}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`dept-head-${department.id}`}>Head</Label>
          <NativeSelect
            id={`dept-head-${department.id}`}
            value={managerId}
            disabled={department.status === "ARCHIVED"}
            onChange={(event) => setManagerId(event.target.value)}
          >
            <option value="">No head</option>
            {options.map((head) => (
              <option key={head.id} value={head.id}>
                {head.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button type="button" variant="primary" disabled={pending} onClick={() => save()}>
            Save
          </Button>
          {department.status === "ACTIVE" ? (
            <Button type="button" variant="outline" disabled={pending} onClick={() => save("ARCHIVED")}>
              Archive
            </Button>
          ) : (
            <Button type="button" variant="outline" disabled={pending} onClick={() => save("ACTIVE")}>
              Restore
            </Button>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Status: {department.status}</p>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </Card>
  );
}
