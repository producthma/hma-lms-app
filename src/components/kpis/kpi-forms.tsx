"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/shared/card-grid";
import { NativeSelect } from "@/components/shared/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type KpiDepartmentOption = { id: string; name: string };
export type KpiCourseOption = { id: string; title: string; courseCode: string; status?: string };
export type KpiPersonOption = { id: string; name: string; email: string };

export type KpiEditorValue = {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  direction: "HIGHER_IS_BETTER" | "LOWER_IS_BETTER";
  target: number;
  thresholdPct: number;
  frequency: "MONTHLY" | "QUARTERLY";
  consecutiveCycles: number;
  deadlineDays: number;
  mandatory: boolean;
  status: "ACTIVE" | "ARCHIVED";
  scoreCount: number;
};

export function KpiCreateForm({
  departments,
  fixedDepartmentId,
}: {
  departments: KpiDepartmentOption[];
  fixedDepartmentId?: string;
}) {
  const router = useRouter();
  const [departmentId, setDepartmentId] = useState(fixedDepartmentId ?? departments[0]?.id ?? "");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("%");
  const [direction, setDirection] = useState<"HIGHER_IS_BETTER" | "LOWER_IS_BETTER">("HIGHER_IS_BETTER");
  const [target, setTarget] = useState("100");
  const [thresholdPct, setThresholdPct] = useState("80");
  const [frequency, setFrequency] = useState<"MONTHLY" | "QUARTERLY">("MONTHLY");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const response = await fetch("/api/kpis", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departmentId: fixedDepartmentId ?? departmentId,
        name,
        unit,
        direction,
        target: Number(target),
        thresholdPct: Number(thresholdPct),
        frequency,
      }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not create the KPI");
      return;
    }
    setName("");
    setUnit("%");
    setDirection("HIGHER_IS_BETTER");
    setTarget("100");
    setThresholdPct("80");
    setFrequency("MONTHLY");
    setMessage("KPI created.");
    router.refresh();
  }

  return (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">Add KPI</h2>
      <form className="grid gap-3 md:grid-cols-3" onSubmit={onSubmit}>
        {fixedDepartmentId ? null : (
          <div className="space-y-1">
            <Label htmlFor="kpi-create-department">Department</Label>
            <NativeSelect
              id="kpi-create-department"
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
            >
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="kpi-create-name">Name</Label>
          <Input id="kpi-create-name" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-create-unit">Unit</Label>
          <Input id="kpi-create-unit" value={unit} onChange={(event) => setUnit(event.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-create-direction">Direction</Label>
          <NativeSelect
            id="kpi-create-direction"
            value={direction}
            onChange={(event) => setDirection(event.target.value as "HIGHER_IS_BETTER" | "LOWER_IS_BETTER")}
          >
            <option value="HIGHER_IS_BETTER">Higher is better</option>
            <option value="LOWER_IS_BETTER">Lower is better</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-create-target">Target</Label>
          <Input id="kpi-create-target" value={target} onChange={(event) => setTarget(event.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-create-threshold">Threshold %</Label>
          <Input
            id="kpi-create-threshold"
            value={thresholdPct}
            onChange={(event) => setThresholdPct(event.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-create-frequency">Frequency</Label>
          <NativeSelect
            id="kpi-create-frequency"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value as "MONTHLY" | "QUARTERLY")}
          >
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
          </NativeSelect>
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="primary" disabled={pending}>
            Create KPI
          </Button>
        </div>
      </form>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </Card>
  );
}

export function KpiEditor({ kpi }: { kpi: KpiEditorValue }) {
  const router = useRouter();
  const locked = kpi.scoreCount > 0;
  const [name, setName] = useState(kpi.name);
  const [description, setDescription] = useState(kpi.description ?? "");
  const [unit, setUnit] = useState(kpi.unit);
  const [direction, setDirection] = useState(kpi.direction);
  const [target, setTarget] = useState(String(kpi.target));
  const [thresholdPct, setThresholdPct] = useState(String(kpi.thresholdPct));
  const [frequency, setFrequency] = useState(kpi.frequency);
  const [consecutiveCycles, setConsecutiveCycles] = useState(String(kpi.consecutiveCycles));
  const [deadlineDays, setDeadlineDays] = useState(String(kpi.deadlineDays));
  const [mandatory, setMandatory] = useState(kpi.mandatory);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function save(body: Record<string, unknown>) {
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/kpis/${kpi.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { error?: { message: string } };
    setPending(false);
    if (!response.ok) {
      setMessage(payload.error?.message ?? "Could not save the KPI");
      return;
    }
    setMessage("KPI saved.");
    router.refresh();
  }

  return (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">Edit KPI</h2>
      <form
        className="grid gap-3 md:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save({
            name,
            description,
            unit,
            direction,
            target: Number(target),
            thresholdPct: Number(thresholdPct),
            frequency,
            consecutiveCycles: Number(consecutiveCycles),
            deadlineDays: Number(deadlineDays),
            mandatory,
          });
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-name">Name</Label>
          <Input id="kpi-edit-name" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-unit">Unit</Label>
          <Input id="kpi-edit-unit" value={unit} onChange={(event) => setUnit(event.target.value)} required />
        </div>
        <div className="space-y-1 md:col-span-3">
          <Label htmlFor="kpi-edit-description">Description</Label>
          <Input
            id="kpi-edit-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-direction">Direction</Label>
          <NativeSelect
            id="kpi-edit-direction"
            value={direction}
            disabled={locked}
            onChange={(event) => setDirection(event.target.value as "HIGHER_IS_BETTER" | "LOWER_IS_BETTER")}
          >
            <option value="HIGHER_IS_BETTER">Higher is better</option>
            <option value="LOWER_IS_BETTER">Lower is better</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-frequency">Frequency</Label>
          <NativeSelect
            id="kpi-edit-frequency"
            value={frequency}
            disabled={locked}
            onChange={(event) => setFrequency(event.target.value as "MONTHLY" | "QUARTERLY")}
          >
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-target">Default target (used for new assignments)</Label>
          <Input id="kpi-edit-target" value={target} onChange={(event) => setTarget(event.target.value)} required />
          <p className="text-sm text-muted-foreground">
            Changing this does not change anyone&apos;s personal target. Use the table below for that.
          </p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-threshold">Threshold %</Label>
          <Input
            id="kpi-edit-threshold"
            value={thresholdPct}
            onChange={(event) => setThresholdPct(event.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-cycles">Consecutive cycles</Label>
          <Input
            id="kpi-edit-cycles"
            value={consecutiveCycles}
            onChange={(event) => setConsecutiveCycles(event.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-edit-deadline">Deadline days</Label>
          <Input
            id="kpi-edit-deadline"
            value={deadlineDays}
            onChange={(event) => setDeadlineDays(event.target.value)}
            required
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mandatory}
            onChange={(event) => setMandatory(event.target.checked)}
          />
          Mandatory training
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <Button type="submit" variant="primary" disabled={pending || kpi.status === "ARCHIVED"}>
            Save KPI
          </Button>
          {kpi.status === "ACTIVE" ? (
            <Button
              type="button"
              disabled={pending}
              onClick={() => void save({ status: "ARCHIVED" })}
            >
              Archive
            </Button>
          ) : (
            <Button
              type="button"
              disabled={pending}
              onClick={() => void save({ status: "ACTIVE" })}
            >
              Restore
            </Button>
          )}
        </div>
      </form>
      <p className="mt-2 text-sm text-muted-foreground">
        Status: {kpi.status}. Target, threshold, and rule changes apply only to later scores.
        {locked ? " Direction and frequency stay locked because scores already exist." : ""}
      </p>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </Card>
  );
}

export function KpiCourseLinksEditor({
  kpiId,
  courses,
  linkedCourseIds,
}: {
  kpiId: string;
  courses: KpiCourseOption[];
  linkedCourseIds: string[];
}) {
  const router = useRouter();
  const available = courses.filter(
    (course) => !linkedCourseIds.includes(course.id) && (course.status == null || course.status === "PUBLISHED"),
  );
  const [courseId, setCourseId] = useState(available[0]?.id ?? "");
  const [message, setMessage] = useState("");

  async function link() {
    const response = await fetch(`/api/kpis/${kpiId}/courses`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ courseId }),
    });
    const body = (await response.json()) as { data?: { affectedCount?: number }; error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not link the course");
      return;
    }
    const affected = body.data?.affectedCount;
    setMessage(
      affected == null
        ? "Course linked."
        : `Course linked. This change affects ${affected} ${affected === 1 ? "person" : "people"} assigned this KPI.`,
    );
    router.refresh();
  }

  async function unlink(id: string) {
    const response = await fetch(`/api/kpis/${kpiId}/courses/${id}`, { method: "DELETE" });
    const body = (await response.json()) as { data?: { affectedCount?: number }; error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not unlink the course");
      return;
    }
    const affected = body.data?.affectedCount;
    setMessage(
      affected == null
        ? "Course unlinked."
        : `Course unlinked. This change affects ${affected} ${affected === 1 ? "person" : "people"} assigned this KPI.`,
    );
    router.refresh();
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="kpi-link-course">Link a course</Label>
          <NativeSelect
            id="kpi-link-course"
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
          >
            {available.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title} ({course.courseCode})
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="button" variant="primary" disabled={!courseId} onClick={() => void link()}>
          Link course
        </Button>
      </div>
      {linkedCourseIds.map((id) => {
        const course = courses.find((item) => item.id === id);
        return (
          <div key={id} className="flex items-center justify-between gap-2 text-sm">
            <span>{course ? `${course.title} (${course.courseCode})` : id}</span>
            <Button type="button" onClick={() => void unlink(id)}>
              Unlink
            </Button>
          </div>
        );
      })}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}

export function KpiExclusionEditor({
  kpiId,
  people,
  excludedIds,
}: {
  kpiId: string;
  people: KpiPersonOption[];
  excludedIds: string[];
}) {
  const router = useRouter();
  const available = people.filter((person) => !excludedIds.includes(person.id));
  const [userId, setUserId] = useState(available[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");

  async function exclude() {
    const response = await fetch(`/api/kpis/${kpiId}/exclusions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId, reason }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not add the exclusion");
      return;
    }
    setReason("");
    setMessage("Exclusion saved.");
    router.refresh();
  }

  async function remove(id: string) {
    const response = await fetch(`/api/kpis/${kpiId}/exclusions/${id}`, { method: "DELETE" });
    const body = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      setMessage(body.error?.message ?? "Could not remove the exclusion");
      return;
    }
    setMessage("Exclusion removed.");
    router.refresh();
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
        <div className="space-y-1">
          <Label htmlFor="kpi-exclude-person">Exclude someone</Label>
          <NativeSelect
            id="kpi-exclude-person"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            {available.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} ({person.email})
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-exclude-reason">Reason</Label>
          <Input
            id="kpi-exclude-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <div className="flex items-end">
          <Button type="button" variant="primary" disabled={!userId} onClick={() => void exclude()}>
            Exclude
          </Button>
        </div>
      </div>
      {excludedIds.map((id) => {
        const person = people.find((item) => item.id === id);
        return (
          <div key={id} className="flex items-center justify-between gap-2 text-sm">
            <span>{person ? `${person.name} (${person.email})` : id}</span>
            <Button type="button" onClick={() => void remove(id)}>
              Remove exclusion
            </Button>
          </div>
        );
      })}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}
