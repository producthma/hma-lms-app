"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { NativeSelect } from "@/components/shared/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type OrgDepartmentOption = { id: string; name: string };
export type OrgManagerOption = {
  id: string;
  name: string;
  role: string;
  departmentId: string | null;
};

type UserFormValue = {
  name: string;
  email: string;
  role: "EMPLOYEE" | "MANAGER" | "ADMIN";
  departmentId: string;
  managerId: string;
  jobTitle: string;
  employeeCode: string;
};

export function UserCreateForm({
  departments,
  managers,
}: {
  departments: OrgDepartmentOption[];
  managers: OrgManagerOption[];
}) {
  return (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">Add user</h2>
      <UserFields
        departments={departments}
        managers={managers}
        submitLabel="Create user"
        initial={{
          name: "",
          email: "",
          role: "EMPLOYEE",
          departmentId: "",
          managerId: "",
          jobTitle: "",
          employeeCode: "",
        }}
        onSave={async (value) => {
          const response = await fetch("/api/users", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload(value)),
          });
          return response;
        }}
        successMessage="User created with no password. Send the welcome email when you are ready."
        resetOnSuccess
      />
    </Card>
  );
}

export function UserEditForm({
  userId,
  status,
  departments,
  managers,
  initial,
}: {
  userId: string;
  status: string;
  departments: OrgDepartmentOption[];
  managers: OrgManagerOption[];
  initial: UserFormValue;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function setStatus(next: "deactivate" | "reactivate") {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/users/${userId}/${next}`, { method: "POST" });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not update status");
      return;
    }
    setMessage(next === "deactivate" ? "User deactivated. Open assignments were cancelled." : "User reactivated. Earlier assignments were not restored.");
    router.refresh();
  }

  return (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">Edit user</h2>
      <UserFields
        departments={departments}
        managers={managers.filter((manager) => manager.id !== userId)}
        submitLabel="Save user"
        initial={initial}
        onSave={async (value) =>
          fetch(`/api/users/${userId}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload(value)),
          })
        }
        successMessage="User saved."
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {status === "ACTIVE" ? (
          <Button type="button" variant="destructive" disabled={pending} onClick={() => setStatus("deactivate")}>
            Deactivate
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={pending} onClick={() => setStatus("reactivate")}>
            Reactivate
          </Button>
        )}
      </div>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </Card>
  );
}

function UserFields({
  departments,
  managers,
  initial,
  submitLabel,
  successMessage,
  resetOnSuccess = false,
  onSave,
}: {
  departments: OrgDepartmentOption[];
  managers: OrgManagerOption[];
  initial: UserFormValue;
  submitLabel: string;
  successMessage: string;
  resetOnSuccess?: boolean;
  onSave: (value: UserFormValue) => Promise<Response>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const admin = value.role === "ADMIN";

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const response = await onSave(value);
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not save the user");
      return;
    }
    setMessage(successMessage);
    if (resetOnSuccess) {
      setValue(initial);
    }
    router.refresh();
  }

  return (
    <form className="grid gap-3 md:grid-cols-2" onSubmit={onSubmit}>
      <Field label="Name" id="user-name">
        <Input id="user-name" value={value.name} onChange={(event) => setValue({ ...value, name: event.target.value })} required />
      </Field>
      <Field label="Email" id="user-email">
        <Input id="user-email" type="email" value={value.email} onChange={(event) => setValue({ ...value, email: event.target.value })} required />
      </Field>
      <Field label="Role" id="user-role">
        <NativeSelect
          id="user-role"
          value={value.role}
          onChange={(event) =>
            setValue({
              ...value,
              role: event.target.value as UserFormValue["role"],
              departmentId: event.target.value === "ADMIN" ? "" : value.departmentId,
              managerId: event.target.value === "ADMIN" ? "" : value.managerId,
            })
          }
        >
          <option value="EMPLOYEE">Employee</option>
          <option value="MANAGER">Manager</option>
          <option value="ADMIN">Admin</option>
        </NativeSelect>
      </Field>
      <Field label="Department" id="user-department">
        <NativeSelect
          id="user-department"
          value={value.departmentId}
          disabled={admin}
          onChange={(event) => setValue({ ...value, departmentId: event.target.value })}
        >
          <option value="">{admin ? "No department" : "Choose department"}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Manager" id="user-manager">
        <NativeSelect
          id="user-manager"
          value={value.managerId}
          disabled={admin}
          onChange={(event) => setValue({ ...value, managerId: event.target.value })}
        >
          <option value="">{value.role === "EMPLOYEE" ? "Choose manager" : "No manager"}</option>
          {managers.map((manager) => (
            <option key={manager.id} value={manager.id}>
              {manager.name} ({manager.role})
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Job title" id="user-job">
        <Input id="user-job" value={value.jobTitle} onChange={(event) => setValue({ ...value, jobTitle: event.target.value })} />
      </Field>
      <Field label="Employee code" id="user-code">
        <Input id="user-code" value={value.employeeCode} onChange={(event) => setValue({ ...value, employeeCode: event.target.value })} />
      </Field>
      <div className="flex items-end">
        <Button type="submit" variant="primary" disabled={pending}>
          {submitLabel}
        </Button>
      </div>
      {message ? <p className="text-sm md:col-span-2">{message}</p> : null}
    </form>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function payload(value: UserFormValue) {
  const admin = value.role === "ADMIN";
  return {
    name: value.name,
    email: value.email,
    role: value.role,
    departmentId: admin ? null : value.departmentId || null,
    managerId: admin ? null : value.managerId || null,
    jobTitle: value.jobTitle || null,
    employeeCode: value.employeeCode || null,
  };
}
