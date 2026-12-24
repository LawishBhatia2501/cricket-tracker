import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("mobile scorer can start, reload, select the chase lineup and finish", async ({
  page,
}) => {
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto("/quick");
  await page.getByText("Create account", { exact: true }).click();
  await page.locator("#name").fill("Scorer");
  await page.locator("#email").fill(randomUUID() + "@example.org");
  await page.locator("#password").fill(randomUUID());
  await page.locator("[type=submit]").click();
  for (const [name, value] of Object.entries({
    team1: "East",
    team2: "West",
    players1: "Alex, Ben, Cam",
    players2: "Dev, Eli, Fran",
    overs: "1",
  })) {
    await page.locator("[name=" + name + "]").fill(value);
  }
  await page.getByText("Start scoring", { exact: true }).click();
  await page.waitForURL("**/umpire/scorer/*");
  const ball = async (n) => {
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/events") &&
        r.request().postDataJSON()?.event === "delivery",
    );
    await page.getByRole("button", { name: String(n), exact: true }).click();
    const body = await (await response).json();
    expect(body.success).toBe(true);
    return body.events.find((e) => e.name === "matchState").data;
  };
  await ball(4);
  await expect(page.getByText("4/0", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("4/0", { exact: true })).toBeVisible();
  for (let n = 2; n <= 6; n++) {
    const state = await ball(0);
    if (n < 6)
      await expect(
        page.getByText("(0." + n + "/1)", { exact: true }),
      ).toBeVisible();
    else expect(state.targetScore).toBe(5);
  }
  await page.getByText("Dev", { exact: true }).last().click();
  await page
    .getByRole("button", { name: /Non-Str/i })
    .first()
    .click();
  await page.getByText("Eli", { exact: true }).last().click();
  await page
    .getByRole("button", { name: /^bowler/i })
    .first()
    .click();
  await page.getByText("Alex", { exact: true }).last().click();
  await page.getByRole("button", { name: /start 2nd innings/i }).click();
  await expect(page.getByText(/Dev \*/).first()).toBeVisible();
  await ball(6);
  await expect(page.getByText("West won by 2 wickets")).toBeVisible();
  await expect(page.getByText("Alex 0/6")).toBeVisible();
  await page.getByText("Top Performers", { exact: true }).click();
  await page.goto("/players");
  const batter = page.getByRole("row").filter({ hasText: "Dev" }).first();
  await expect(batter).toBeVisible();
  await expect(
    batter.getByRole("cell", { name: "-", exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Back/ })).toBeInViewport();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  expect(failures).toEqual([]);
});
