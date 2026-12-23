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

  test("admin can open sync, users, and download issues after the fixture sync", async ({ page }) => {
    await signIn(page, "admin@example.com");
    await page.goto("/admin/sync");
    await expect(page.getByRole("heading", { name: /sync/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /download csv/i })).toBeVisible();
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: /users/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /send welcome emails/i })).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: /organisation dashboard/i })).toBeVisible();
    await expect(page.getByRole("main").getByText("Active users", { exact: true })).toBeVisible();
    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { level: 1, name: /settings/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^save$/i }).first()).toBeVisible();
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

  test("manager can open team assignments and reviews", async ({ page }) => {
    await signIn(page, "sales.manager@example.com");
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
}
