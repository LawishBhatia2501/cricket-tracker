import { test, expect } from "@playwright/test";

test("fans can recover from an empty response and search a tournament on mobile", async ({
  page,
}) => {
  const teams = [
    { name: "East", score: "136/3" },
    { name: "West", score: "" },
  ];
  const match = {
    teams,
    competition: "Indian Premier League",
    state: "live",
    series: "8048/2026",
    id: "1527674",
    start: "2026-03-28T12:00:00Z",
  };
  let retry = false;
  await page.route(/\/api\/cricket/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      "/api/cricket",
      "",
    );
    let data = {};
    if (path === "") {
      data = { matches: retry ? [match] : [] };
    } else if (path === "/series/8048/2026")
      data = { name: match.competition, matches: [match] };
    else if (path.endsWith("players/0"))
      data = {
        players: [
          {
            id: "253802",
            name: "V Kohli",
            team: "East",
            runs: 53,
            wickets: 1,
            matches: 1,
            balls: 30,
          },
        ],
        available: 1,
        total: 1,
        next: null,
      };
    else if (path.includes("/player/"))
      data = {
        player: {
          name: "V Kohli",
          first: "2008",
          last: "2026",
          formats: { Test: { matches: 123, runs: 9230 } },
        },
        through: "2026",
      };
    else if (path.includes("/bio/")) data = { name: "Virat Kohli" };
    else if (path === "/1527674") data = { ...match, innings: [] };
    await route.fulfill({
      json: { ...data, success: true, updated: Date.now() },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  retry = true;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator(".ct-card")).toContainText("136/3");
  await page.getByLabel("Search teams").fill("west");
  await expect(page.locator(".ct-card")).toContainText("East");
  await page.getByTitle("Indian Premier League").click();
  await page.getByRole("button", { name: "Player stats" }).click();
  await page.getByRole("button", { name: "Bowling" }).click();
  await expect(page.getByRole("columnheader", { name: "Wkts" })).toBeVisible();
  await page.getByRole("link", { name: "V Kohli" }).click();
  await expect(
    page.getByRole("heading", { name: "Virat Kohli" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "9230" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("popular order can be switched to match time without losing results", async ({
  page,
}) => {
  const match = (id, name, scheduleOrder) => ({
    id,
    teams: [{ name }, { name: "Away" }],
    state: "upcoming",
    scheduleOrder,
  });
  const first = match("123456", "Popular team", 1);
  const second = match("123457", "Early team", 0);
  await page.route(/\/api\/cricket/, (route) =>
    route.fulfill({
      json: {
        success: true,
        matches: [first, second],
        updated: Date.now(),
        ...first,
      },
    }),
  );
  await page.goto("/");
  const cards = page.locator(".ct-card");
  await expect(cards.first()).toContainText("Popular team");
  await page.getByRole("button", { name: "Match time" }).click();
  await expect(cards.first()).toContainText("Early team");
  await page.getByRole("button", { name: "Popular", exact: true }).click();
  await expect(cards.first()).toContainText("Popular team");
  await expect(cards).toHaveCount(2);
});
