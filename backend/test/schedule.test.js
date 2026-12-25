const { test } = require("node:test");
const assert = require("node:assert/strict");
const { panels, mergeFixtures, parseBoard } = require("../src/utils/schedule");
const { fixtures } = require("../src/utils/feed");
const { career, searchPlayers, seriesStats } = require("../src/utils/players");
const board = (state = "pre", score = "") => ({
  leagues: [{ id: "8048", name: "IPL" }],
  events: [
    {
      id: "1527674",
      season: { year: 2026 },
      date: "2026-03-28T14:00Z",
      competitions: [
        {
          competitors: [
            { team: { displayName: "East", id: 1 }, score },
            { team: { displayName: "West", id: 2 } },
          ],
          status: { type: { state }, battingTeamId: "1" },
        },
      ],
    },
  ],
});
test("an idle RSS channel still returns scheduled games and results", () => {
  const rss = fixtures(
    "<rss><channel><item><title>No Match in progress..</title></item></channel></rss>",
  );
  const matches = mergeFixtures(
    [panels({ scores: [board()] }), parseBoard(board("post"))],
    rss.matches,
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].series, "8048/2026");
  assert.equal(matches[0].state, "upcoming");
  assert.equal(parseBoard(board("post"))[0].state, "recent");
  assert.deepEqual(parseBoard(board(), "8048", "2025"), []);
});
test("merge live scores by event ID without duplicating a multi-day fixture", () => {
  const row = {
    id: "1527674",
    state: "live",
    teams: [{ name: "East", score: "98/2" }, { name: "West" }],
  };
  const merged = mergeFixtures(
    [parseBoard(board("in")), parseBoard(board("pre"))],
    [row],
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].competition, "IPL");
  assert.equal(merged[0].teams[0].score, "98/2");
  assert.equal(
    mergeFixtures([parseBoard(board("in", "105/3"))], [row])[0].teams[0].score,
    "105/3",
  );
  assert.equal(
    mergeFixtures([parseBoard(board("post"))], [row])[0].state,
    "recent",
  );
  assert.throws(() => panels({ message: "Invalid date" }));
  assert.deepEqual(parseBoard({ events: [{}] }), []);
});
test("player archive links the same ESPN ID across formats", () => {
  assert.equal(career("253802").player.formats.Test.matches, 123);
  assert.equal(career("253802").player.formats.Test.runs, 9230);
  assert.ok(searchPlayers("kohli").players.some((p) => p.id === "253802"));
  assert.equal(career("999999999").player, null);
});
test("season stats combine the archive and missing cards, ignoring future matches and tolerating errors", async () => {
  const matches = [
    { id: "1527674", state: "recent" },
    { id: "9999999", state: "upcoming" },
    ...Array.from({ length: 7 }, (_, i) => ({
      id: String(9900000 + i),
      state: "live",
    })),
  ];
  const loaded = [];
  const read = async (id) => {
    loaded.push(id);
    if (id === "9900001") throw Error("delayed");
    return {
      players: [{ id: "7", team: "East", name: "Alex", runs: 2, matches: 1 }],
      innings: [{ batters: [{}] }],
    };
  };
  const page = await seriesStats({ matches }, 0, read);
  assert.equal(loaded.length, 6);
  assert.equal(page.next, 6);
  assert.equal(page.available, 6);
  assert.equal(page.total, 8);
  assert.equal(page.players.find((p) => p.id === "7").runs, 10);
  assert.ok(page.players.some((p) => p.id === "253802"));
  const last = await seriesStats({ matches }, page.next, read);
  assert.equal(last.next, null);
  assert.equal(last.available, 1);
  assert.equal(last.players.length, 1);
  assert.ok(!loaded.includes("9999999") && !loaded.includes("1527674"));
});
