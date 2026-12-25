const snapshot = require("../../data/interest.json");

// Relative editorial ordering, never an audience count. Log scaling keeps a
// marquee team from outweighing every live game or title decider.
function interest(match) {
  const league = match.series?.split("/")[0];
  const competition = snapshot.competitions[league] || 0;
  const teamViews = match.teams.map((t) => snapshot.teams[t.name] || 0);
  const teams = teamViews[0] + teamViews[1];
  const stage = match.description || "";
  const knockout =
    /semi.?final|quarter.?final|qualifier \d|eliminator|play.?off/i.test(stage);
  const final = !knockout && /\bfinal\b/i.test(stage);
  const international =
    /^(Test|T20I|ODI|Women (Test|T20|ODI))$/i.test(match.format) ||
    /\b(T20I|ODI|Test)\b/i.test(stage);
  const active = match.state === "live" && match.teams.some((t) => t.score);
  const pending = match.state === "live" && !active;
  const unknown = match.teams.some((t) =>
    /^(TBA|TBD|To be (announced|confirmed))$/i.test(t.name),
  );
  return (
    18 * Math.log10(1 + teams / 10000) +
    12 * Math.log10(1 + competition / 10000) +
    (international ? 12 : 0) +
    (match.topEvent ? 10 : 0) +
    (final ? 18 : knockout ? 9 : 0) +
    (active ? 32 : pending ? 5 : 0) -
    (unknown ? 25 : 0)
  );
}

function popularFirst(fixtures) {
  return fixtures
    .map((m, scheduleOrder) => ({
      match: { ...m, scheduleOrder },
      score: interest(m),
    }))
    .sort(
      (a, b) =>
        b.score - a.score || a.match.scheduleOrder - b.match.scheduleOrder,
    )
    .map((entry) => entry.match);
}
module.exports = { popularFirst };
