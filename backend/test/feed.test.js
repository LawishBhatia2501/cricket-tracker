const { test } = require("node:test");
const assert = require("node:assert/strict");
const { scorecard, fixtures } = require("../src/utils/feed");
test("current and scheduled RSS fixtures retain the batting side", () => {
  const row = (title, id) =>
    `<item><title>${title}</title><guid>https://www.cricinfo.com/ci/engine/match/${id}.html</guid></item>`;
  const { matches } = fixtures(
    "<rss><channel>" +
      row("East 85/2 * v West", "1234567") +
      row("India v Sri Lanka", "1234568") +
      "</channel></rss>",
  );
  assert.deepEqual(
    matches.map((m) => m.state),
    ["live", "upcoming"],
  );
  assert.deepEqual(matches[0].teams[0], {
    name: "East",
    score: "85/2",
    batting: true,
  });
});
test("only the batting side supplies an innings, even when fielding data appears first", () => {
  const a = { id: "1", displayName: "East" },
    b = { id: "2", displayName: "West" };
  const player = (team, figures) => ({
    team,
    roster: [
      {
        athlete: { displayName: team.displayName, id: team.id },
        linescores: [
          {
            period: 1,
            linescores: [
              {
                statistics: {
                  categories: [
                    {
                      stats: Object.entries(figures).map(([name, value]) => ({
                        name,
                        value,
                      })),
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    ],
  });
  const card = scorecard(
    {
      header: {
        competitions: [
          {
            id: "1234567",
            status: { type: { state: "in" }, battingTeamId: 1 },
            competitors: [
              {
                team: b,
                linescores: [{ period: 1, runs: 0, isBatting: false }],
              },
              {
                team: a,
                linescores: [
                  { period: 1, score: "14/1", isBatting: true, runs: 14 },
                ],
              },
            ],
          },
        ],
      },
      rosters: [
        player(a, { batted: 1, runs: 14, ballsFaced: 8 }),
        player(b, { bowled: 1, wickets: 1, conceded: 14 }),
      ],
    },
    "1234567",
  );
  assert.equal(card.innings.length, 1);
  assert.equal(card.innings[0].batters[0].runs, 14);
  assert.equal(card.innings[0].bowlers[0].wickets, 1);
});
