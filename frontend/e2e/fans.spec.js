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

test("three featured fixtures count towards twelve and the entire schedule stays searchable", async ({
  page,
}) => {
  const matches = Array.from({ length: 17 }, (_, i) => ({
    id: String(200000 + i),
    teams: [{ name: "Home " + (i + 1) }, { name: "Away" }],
    state: "upcoming",
    scheduleOrder: 16 - i,
  }));
  const calls = [];
  await page.route(/\/api\/cricket/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      "/api/cricket",
      "",
    );
    calls.push(path);
    const payload =
      path === "" ? { matches } : matches.find((m) => "/" + m.id === path);
    await route.fulfill({
      json: { success: true, updated: Date.now(), ...payload },
    });
  });
  await page.goto("/");
  const links = page.locator('article > a[href^="/match/"]');
  await expect(links).toHaveCount(12);
  await expect(
    page.getByLabel("Featured matches").getByRole("link"),
  ).toHaveCount(3);
  await expect(page.getByText("12 of 17 matches")).toBeVisible();
  await page.getByRole("button", { name: "See more (5)" }).click();
  await expect(links).toHaveCount(17);
  expect(
    await links.evaluateAll((els) => els.map((el) => el.getAttribute("href"))),
  ).toEqual(matches.map((m) => "/match/" + m.id));
  await page.getByRole("button", { name: "Show fewer" }).click();
  await expect(links).toHaveCount(12);
  await page.getByLabel("Search teams").fill("Home 17");
  await expect(links).toHaveCount(1);
  await expect(links).toContainText("Home 17");
  await page.getByLabel("Search teams").clear();
  await page.getByRole("button", { name: "Match time" }).click();
  await expect(links.first()).toContainText("Home 17");
  expect(calls).not.toContain("/leaders");
});

test("ICC preview and full rankings switch divisions, roles and international formats", async ({
  page,
}) => {
  const labels = {
    batting: "Batters",
    bowling: "Bowlers",
    "all-rounder": "All-rounders",
  };
  const names = { test: "Tests", odi: "ODIs", t20i: "T20Is" };
  await page.route(/\/api\/cricket/, async (route) => {
    const [division, role] = new URL(route.request().url()).pathname
      .split("/")
      .slice(-2);
    const formats = {};
    for (const format of Object.keys(names)) {
      if (division === "women" && format === "test") continue;
      formats[format] = Array.from({ length: 10 }, (_, i) => ({
        id: i + 1,
        name: [division, role, format, i + 1].join(" "),
        country: "England",
        rank: i + 1,
        rating: 875 - i,
      }));
    }
    await route.fulfill({
      json: {
        success: true,
        matches: [
          {
            id: "200000",
            teams: [{ name: "East" }, { name: "West" }],
            state: "upcoming",
          },
        ],
        formats,
        updated: Date.now(),
      },
    });
  });
  await page.goto("/");
  const rows = page.locator(".ct-icc tbody tr");
  await expect(rows).toHaveCount(5);
  for (const division of ["men", "women"]) {
    await page.getByLabel("Rankings division").selectOption(division);
    for (const [role, label] of Object.entries(labels)) {
      await page.getByRole("button", { name: label, exact: true }).click();
      for (const [format, name] of Object.entries(names)) {
        if (division === "women" && format === "test") {
          await expect(page.getByRole("button", { name })).toHaveCount(0);
          continue;
        }
        await page.getByRole("button", { name, exact: true }).click();
        await expect(rows.first()).toContainText(
          [division, role, format, 1].join(" "),
        );
      }
    }
  }
  await page.getByRole("link", { name: "Top 10" }).click();
  await expect(rows).toHaveCount(10);
  await expect(rows.last()).toContainText("women all-rounder t20i 10");
  await page.reload();
  await expect(rows.last()).toContainText("women all-rounder t20i 10");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
