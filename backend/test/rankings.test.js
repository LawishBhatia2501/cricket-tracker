const { test } = require("node:test");
const assert = require("node:assert/strict");
const { playerRankings } = require("../src/utils/secondary");
const saved = require("../data/rankings.json");

function page(gender, rank) {
  const formatTypesData = { odi: { rank }, t20: { rank } };
  if (gender === "men") formatTypesData.test = { rank };
  const data = { gender, categoryType: "bowlers", formatTypesData };
  return (
    "<script>self.__next_f.push(" +
    JSON.stringify([1, "a:" + JSON.stringify(data)]) +
    ")</script>"
  );
}
const ranked = Array.from({ length: 10 }, (_, i) => ({
  id: String(i + 1),
  rank: String(i + 1),
  country: "England",
  name: "Player " + (i + 1),
  rating: String(800 - i),
}));

test("ICC tables retain the source's tied ranks and ignore players outside the top ten", () => {
  const table = page("men", [
    { ...ranked[9], id: "20", name: "Other player" },
    ...ranked,
    { ...ranked[9], id: "21", rank: "12" },
  ]);
  const result = playerRankings(table, "men", "bowling");
  assert.deepEqual(Object.keys(result), ["test", "odi", "t20i"]);
  assert.deepEqual(
    result.t20i.map((p) => p.rank),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10],
  );
  assert.equal(result.odi[0].rating, 800);
  assert.equal(result.test[0].name, "Player 1");
});

test("ICC data must match the requested division and role and have a complete table", () => {
  const table = page("women", ranked);
  assert.deepEqual(Object.keys(playerRankings(table, "women", "bowling")), [
    "odi",
    "t20i",
  ]);
  assert.throws(() => playerRankings(table, "men", "bowling"));
  assert.throws(() => playerRankings(table, "women", "batting"));
  assert.throws(() =>
    playerRankings(
      page("women", [{ ...ranked[0], rating: "-" }, ...ranked.slice(1)]),
      "women",
      "bowling",
    ),
  );
  assert.throws(() => playerRankings("<html>offline</html>", "men", "bowling"));
});

test("all fifteen international rankings have a dated backup", () => {
  for (const division of ["men", "women"]) {
    for (const role of ["batting", "bowling", "all-rounder"]) {
      const { formats, updated } = saved[division + "/" + role];
      assert.ok(Number.isFinite(updated));
      for (const format of division === "men"
        ? ["test", "odi", "t20i"]
        : ["odi", "t20i"]) {
        assert.ok(formats[format].length >= 10);
        assert.equal(formats[format][0].rank, 1);
        assert.ok(formats[format].every((p) => p.rating > 0 && p.rank <= 10));
      }
    }
  }
});
