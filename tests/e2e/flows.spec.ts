import { expect, test } from "@playwright/test";

const testUrl = process.env.DATABASE_URL_TEST?.trim() ?? "";

test.describe("release flows", () => {
  test.skip(!testUrl, "DATABASE_URL_TEST is not set, so e2e is skipped and DATABASE_URL is not used");

  test("health reports a version", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.ok()).toBeTruthy();
    const body = await response.json() as { data: { version: string; db: boolean } };
    expect(body.data.version).toBeTruthy();
    expect(body.data.db).toBe(true);
  });

  test("login page is usable on a phone-width screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1, name: /sign in/i })).toBeVisible();
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  });
});

test.describe("sheet to training", () => {
  test.skip(!testUrl, "DATABASE_URL_TEST is not set, so e2e is skipped and DATABASE_URL is not used");

  test("ADMIN login lands on /admin", async ({ page }) => {
    await signIn(page, "admin@example.com");
    await expect(page).toHaveURL(/\/admin\/?$/);
    await expect(page.getByRole("heading", { level: 1, name: /organisation dashboard/i })).toBeVisible({ timeout: 15000 });
  });

  test("admin menu has no My KPIs, My Training, Library, Team Dashboard or Team", async ({ page }) => {
    await signIn(page, "admin@example.com");
    const nav = page.getByRole("navigation", { name: /primary/i });
    await expect(nav.getByRole("link", { name: /^org dashboard$/i })).toBeVisible();
    await expect(nav.getByRole("link", { name: /^my kpis$/i })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /^my training$/i })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /^library$/i })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /^team dashboard$/i })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /^team$/i })).toHaveCount(0);
  });

  test("opening an employee-only page redirects to /admin", async ({ page }) => {
    await signIn(page, "admin@example.com");
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/admin\/?$/);
    await page.goto("/kpis");
    await expect(page).toHaveURL(/\/admin\/?$/);
    await page.goto("/training");
    await expect(page).toHaveURL(/\/admin\/?$/);
    await page.goto("/library");
    await expect(page).toHaveURL(/\/admin\/?$/);
    await page.goto("/manager");
    await expect(page).toHaveURL(/\/admin\/?$/);
  });

  test("GET /api/dashboard/employee returns 403 for ADMIN (EC-U13)", async ({ page }) => {
    await signIn(page, "admin@example.com");
    const response = await page.request.get("/api/dashboard/employee");
    expect(response.status()).toBe(403);
  });

  test("managers and employees are unaffected", async ({ page }) => {
    await signIn(page, "sales.employee@example.com");
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    await expect(page.getByRole("navigation", { name: /primary/i }).getByRole("link", { name: /^my kpis$/i })).toBeVisible();
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
    await signIn(page, "sales.manager@example.com");
    await expect(page).toHaveURL(/\/manager\/?$/);
    await expect(page.getByRole("navigation", { name: /primary/i }).getByRole("link", { name: /^team dashboard$/i })).toBeVisible();
  });

  test("admin can open users and settings without leftover sync screens", async ({ page }) => {
    await signIn(page, "admin@example.com");
    await page.goto("/admin/sync");
    await expect(page.getByRole("heading", { name: /^sync$/i })).toHaveCount(0);
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: /users/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /send welcome emails/i })).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: /organisation dashboard/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("main").getByText("Active users", { exact: true })).toBeVisible();
    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { level: 1, name: /settings/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^save$/i }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /send test email/i })).toBeVisible();
    await expect(page.getByLabel(/recipient/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /^send$/i })).toBeVisible();
    await expect(page.getByText(/sync interval minutes/i)).toHaveCount(0);
    await expect(page.getByText(/sync safety-stop percentage/i)).toHaveCount(0);
  });

  test("employee sees assigned training and library", async ({ page }) => {
    await signIn(page, "sales.employee@example.com");
    await page.goto("/training");
    await expect(page.getByRole("heading", { name: /training/i })).toBeVisible();
    await page.goto("/library");
    await expect(page.getByRole("heading", { name: /library/i })).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: /riley sales/i })).toBeVisible();
    await expect(page.getByRole("main").getByText("Open training", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("button", { name: /open navigation/i })).toBeVisible();
    await page.getByRole("button", { name: /open navigation/i }).click();
    await expect(page.getByRole("link", { name: /^library$/i })).toBeVisible();
  });

  test("manager heatmap and results keep KPIs readable on desktop and phone", async ({ page }) => {
    await signIn(page, "sales.manager@example.com");
    await page.goto("/manager");
    await expect(page.getByRole("heading", { level: 1, name: /team dashboard/i })).toBeVisible();
    await expect(page.getByRole("group", { name: /rows: kpis or people/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /^kpi$/i })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: /calls/i })).toBeVisible();
    await expect(page.getByText("No score yet")).toHaveCount(0);
    await page.getByRole("button", { name: /^people$/i }).click();
    await expect(page.getByRole("columnheader", { name: /^employee$/i })).toBeVisible();
    await page.goto("/manager/results");
    await expect(page.getByRole("button", { name: /save drafts/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /confirm results/i })).toBeVisible();
    await expect(page.getByRole("main").getByText("1 of 2 reasons added").first()).toBeVisible();
    await expect(page.getByRole("main").getByText("Visible to the employee.").first()).toBeVisible();
    await expect(page.getByRole("main").getByLabel(/riley sales · meetings/i)).toHaveCount(0);
    await expect(page.getByText("No result", { exact: true })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/manager");
    await expect(page.getByRole("heading", { name: /riley sales/i })).toBeVisible();
    await page.goto("/manager/results");
    await expect(page.getByRole("heading", { name: /riley sales/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /save drafts/i })).toBeVisible();
  });

  test("admin and manager KPI pages separate default and personal targets", async ({ page }) => {
    await signIn(page, "admin@example.com");
    await page.goto("/admin/kpis");
    await page.getByRole("link", { name: /^calls$/i }).first().click();
    await expect(page.getByLabel(/default target \(used for new assignments\)/i)).toBeVisible();
    await expect(
      page.getByText("Changing this does not change anyone's personal target. Use the table below for that."),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: /personal assignments/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /^person$/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /personal target/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^save$/i }).first()).toBeVisible();
    await expect(page.getByLabel(/set everyone's target to/i)).toBeVisible();
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 15000 });
    await signIn(page, "sales.manager@example.com");
    await page.goto("/manager/kpis");
    await page.getByRole("link", { name: /^calls$/i }).first().click();
    await expect(page.getByLabel(/default target \(used for new assignments\)/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: /personal assignments/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /^person$/i })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByLabel(/set everyone's target to/i)).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /personal target/i })).toBeVisible();
    await expect(page.getByText(/changing a course link affects/i)).toBeVisible();
    await expect(page.getByLabel(/link a course/i)).toBeVisible();
  });

  test("manager can link a published course on the KPI page", async ({ page }) => {
    await signIn(page, "sales.manager@example.com");
    await page.goto("/manager/kpis");
    await page.getByRole("link", { name: /^calls$/i }).first().click();
    await expect(page.getByText(/changing a course link affects/i)).toBeVisible();
    const courseSelect = page.getByLabel(/link a course/i);
    const optionLabel = (await courseSelect.locator("option").first().textContent())?.trim() ?? "";
    expect(optionLabel.length).toBeGreaterThan(0);
    await courseSelect.selectOption({ label: optionLabel });
    await page.getByRole("button", { name: /^link course$/i }).click();
    await expect(page.getByText(/course linked/i)).toBeVisible();
    await expect(page.getByRole("main").getByText(optionLabel, { exact: true })).toBeVisible();
    await page.getByRole("main").getByText(optionLabel, { exact: true }).locator("..").getByRole("button", { name: /^unlink$/i }).click();
    await expect(page.getByText(/course unlinked/i)).toBeVisible();
  });

  test("saved score reasons close on the results page and show on the employee KPI", async ({ page }) => {
    await signIn(page, "sales.manager@example.com");
    await page.goto("/manager/results");
    await expect(page.getByRole("main").getByText("1 of 2 reasons added").first()).toBeVisible();
    await expect(page.getByRole("main").getByLabel(/riley sales · meetings/i)).toHaveCount(0);
    await page.getByRole("main").getByLabel(/riley sales · calls/i).first().fill("Missed the weekly call target");
    await page.getByRole("main").getByRole("button", { name: /save reason/i }).first().click();
    await expect(page.getByRole("main").getByText("2 of 2 reasons added").first()).toBeVisible();
    await expect(page.getByRole("main").getByText("All reasons added").first()).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: /save reason/i })).toHaveCount(0);
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 15000 });
    await signIn(page, "sales.employee@example.com");
    await page.goto("/kpis");
    await page.getByRole("link", { name: /calls/i }).first().click();
    await expect(page.getByText("Missed the weekly call target")).toBeVisible();
    await page.goto("/kpis");
    await page.getByRole("link", { name: /meetings/i }).first().click();
    await expect(page.getByText("Recounted the November meetings")).toBeVisible();
  });

  test("employee My KPIs and manager person page show monthly tracking", async ({ page }) => {
    await signIn(page, "sales.employee@example.com");
    await page.goto("/kpis");
    await expect(page.getByRole("heading", { level: 1, name: /my kpis/i })).toBeVisible();
    await page.getByRole("link", { name: /calls/i }).first().click();
    await expect(page.getByText(/personal target 100/i)).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /personal target/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /^met$/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /^reason$/i })).toBeVisible();
    await expect(page.getByRole("cell", { name: /not met/i })).toBeVisible();
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 15000 });
    await signIn(page, "sales.manager@example.com");
    await page.goto("/manager/team");
    await page.getByRole("link", { name: /riley sales/i }).click();
    await expect(page.getByRole("heading", { name: /assign a kpi/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /personal target/i }).first()).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("heading", { name: /assign a kpi/i })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /^month$/i }).first()).toBeVisible();
  });

  test("admin can delete an unused course and a manager cannot see delete", async ({ page }) => {
    await signIn(page, "admin@example.com");
    await page.goto("/admin/courses");
    const courseCode = `DEV-DEL-${Date.now()}`;
    const courseTitle = `Dummy delete ${courseCode}`;
    const adminMain = page.getByRole("main");
    await adminMain.locator("#course-create-code").fill(courseCode);
    await adminMain.locator("#course-create-title").fill(courseTitle);
    await adminMain.locator("#course-create-category").fill("Sales");
    await adminMain.getByRole("button", { name: /create draft/i }).click();
    await expect(page.getByRole("heading", { level: 1, name: courseTitle })).toBeVisible({ timeout: 15000 });
    await expect(adminMain.getByRole("button", { name: /^archive$/i })).toBeVisible();
    await expect(adminMain.getByRole("button", { name: /^delete$/i })).toBeEnabled();
    await adminMain.getByRole("button", { name: /^delete$/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: new RegExp(`delete ${courseCode} permanently`, "i") })).toBeVisible();
    await expect(dialog.getByText(/0 content items/i)).toBeVisible();
    await dialog.locator("#course-delete-code").fill(courseCode);
    await dialog.getByRole("button", { name: /delete permanently/i }).click();
    await expect(page).toHaveURL(/\/admin\/courses\/?$/);
    await expect(page.getByRole("main").getByRole("link", { name: courseTitle })).toHaveCount(0);

    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 15000 });
    await signIn(page, "sales.manager@example.com");
    await page.goto("/manager/courses");
    await page.getByRole("main").getByRole("link", { name: /objection handling/i }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: /^delete$/i })).toHaveCount(0);
    const managerDelete = await page.request.delete("/api/courses/missing", {
      data: { courseCode },
    });
    expect(managerDelete.status()).toBe(403);
  });

  test("manager can open team assignments and reviews", async ({ page }) => {
    await signIn(page, "sales.manager@example.com");
    await expect(page.getByRole("navigation", { name: /primary/i }).getByRole("link", { name: /^courses$/i })).toBeVisible();
    await page.goto("/manager/courses");
    await expect(page.getByRole("heading", { level: 1, name: /^courses$/i })).toBeVisible();
    await page.goto("/admin/courses");
    await expect(page).not.toHaveURL(/\/admin\/courses/);
    await page.goto("/manager/assignments");
    await expect(page.getByRole("heading", { level: 1, name: /assignment/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /assign training/i })).toBeVisible();
    const manage = page.getByRole("button", { name: /^manage$/i }).first();
    if (await manage.count()) {
      await manage.click();
      await expect(page.getByRole("button", { name: /^save$/i })).toBeVisible();
      await expect(page.getByRole("button", { name: /^remove$/i })).toBeVisible();
      await expect(page.getByRole("button", { name: /^swap$/i })).toBeVisible();
    }
    await page.goto("/manager/reviews");
    await expect(page.getByRole("heading", { name: /review/i })).toBeVisible();
    await page.goto("/whats-new");
    await expect(page.getByRole("heading", { level: 1, name: /what's new/i })).toBeVisible();
  });

  test("inactive employee cannot sign in", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(/email/i).fill("former.employee@example.com");
    await page.getByLabel(/password/i).fill("DevPassword1");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page.getByRole("alert")).toBeVisible();
  });
});

async function signIn(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill("DevPassword1");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible({ timeout: 15000 });
  const dismiss = page.getByRole("button", { name: /^dismiss$/i });
  if (await dismiss.isVisible()) {
    await dismiss.click();
    await expect(dismiss).toHaveCount(0);
  }
}
