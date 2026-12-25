const fs = require("node:fs");
const path = require("node:path");
const { gunzipSync } = require("node:zlib");

// Lazy load only for the statistics views. Static paths allow Vercel to trace both files.
let archive, index;
function careers() {
  return (archive ??= JSON.parse(
    gunzipSync(
      fs.readFileSync(path.join(__dirname, "../../data/careers.json.gz")),
    ),
  ));
}
function games() {
  return (index ??= JSON.parse(
    gunzipSync(
      fs.readFileSync(path.join(__dirname, "../../data/matches.json.gz")),
    ),
  ).games);
}
function career(id) {
  const { players, through } = careers();
  return { player: players[id] || null, through, updated: Date.now() };
}

const fields = [
  "matches",
  "runs",
  "balls",
  "outs",
  "fours",
  "sixes",
  "wickets",
  "deliveries",
  "conceded",
  "catches",
  "stumpings",
];
function aggregate(rows) {
  const totals = new Map();
  for (const p of rows) {
    const id = String(p.id);
    const total = totals.get(id) || { id, team: p.team, name: p.name };
    if (p.name) total.name = p.name;
    for (const field of fields)
      total[field] = (total[field] || 0) + (p[field] || 0);
    totals.set(id, total);
  }
  return [...totals.values()];
}

// The archive covers most completed games. Fetch only missing/new scorecards
// in bounded pages, so a long season cannot cause a burst of hundreds of calls.
async function seriesStats(series, offset, detail) {
  const played = series.matches
    .filter((m) => m.state !== "upcoming")
    .sort((a, b) => a.id.localeCompare(b.id));
  const gamesById = games();
  const recorded = played.filter(
    (m) => m.state === "recent" && gamesById[m.id],
  );
  const missing = played.filter(
    (m) => m.state !== "recent" || !gamesById[m.id],
  );
  const batch = missing.slice(offset, offset + 6);
  const results = await Promise.allSettled(batch.map((m) => detail(m.id)));
  const cards = results
    .map((r) => r.value)
    .filter(
      (c) =>
        !c?.source &&
        c?.players.length &&
        c.innings.some((i) => i.batters.length),
    );
  const rows = offset ? [] : recorded.flatMap((m) => gamesById[m.id]);
  const players = aggregate(rows.concat(cards.flatMap((c) => c.players)));
  for (const p of players) p.name ||= careers().players[p.id]?.name;
  const end = offset + batch.length;
  return {
    players,
    total: played.length,
    available: cards.length + (offset ? 0 : recorded.length),
    next: end < missing.length ? end : null,
    updated: series.updated,
    stale: series.stale || cards.some((c) => c.stale),
  };
}
function searchPlayers(q) {
  const word = String(q || "")
    .trim()
    .toLowerCase()
    .slice(0, 60);
  if (word.length < 2) return { players: [] };
  // Cricsheet often uses an initial and a surname (e.g. V Kohli).
  const parts = word.split(/\s+/);
  const initialled = parts[0][0] + " " + parts.at(-1);
  const entries = Object.entries(careers().players)
    .filter(
      ([, p]) =>
        p.name.toLowerCase().includes(word) ||
        (parts.length > 1 && p.name.toLowerCase() === initialled),
    )
    .map(([id, p]) => ({
      id,
      name: p.name,
      first: p.first,
      last: p.last,
      matches: Object.values(p.formats).reduce((a, b) => a + b.matches, 0),
    }))
    .sort((a, b) => b.matches - a.matches);
  return { players: entries.slice(0, 30), total: entries.length };
}
module.exports = { career, aggregate, seriesStats, searchPlayers };
