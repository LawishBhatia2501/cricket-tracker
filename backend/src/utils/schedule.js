const { popularFirst } = require("./interest");
const day = (time) => new Date(time).toISOString().slice(0, 10);
const states = { in: "live", pre: "upcoming", post: "recent" };

function parseBoard(board, seriesId, season) {
  const league = board.leagues?.[0] || {};
  const matches = [];
  for (const event of board.events || []) {
    // The WTC season includes bilateral tours that have their own season years.
    if (
      season &&
      (!event.season?.type || String(event.season.type) === String(seriesId)) &&
      event.season?.year &&
      String(event.season.year) !== String(season)
    )
      continue;
    const game = event.competitions?.[0];
    const state = states[game?.status?.type?.state];
    if (!state || !/^\d{5,9}$/.test(event.id) || game.competitors?.length !== 2)
      continue;
    const teams = game.competitors.map((c) => ({
      name: c.team?.displayName || c.team?.name || c.team?.abbreviation,
      abbr: c.team?.abbreviation,
      batting:
        state === "live" &&
        !!c.team?.id &&
        String(c.team.id) === String(game.status.battingTeamId),
      score: c.score || "",
    }));
    if (teams.some((t) => !t.name)) continue;
    const series = seriesId || league.id || event.season?.type;
    const year = season || event.season?.year || board.season?.year;
    matches.push({
      id: String(event.id),
      topEvent: event.isTopEvent === true,
      teams,
      state,
      start: game.date || event.date,
      venue: game.venue?.fullName,
      description: game.description,
      competition:
        league.name ||
        event.description?.split(", ").at(-1)?.split(" at ")[0] ||
        "Cricket",
      series: series && year ? series + "/" + year : null,
      format: game.class?.generalClassCard,
      summary: game.status.summary || game.status.type.description,
    });
  }
  return matches;
}

function panels(data) {
  if (!Array.isArray(data?.scores) || data.message)
    throw Error("Invalid schedule");
  return data.scores.flatMap((board) => parseBoard(board));
}

function mergeFixtures(days, rss = []) {
  const byId = new Map();
  // A multi-day Test appears on several dates. Prefer the current day's panel.
  for (const match of days.flat())
    if (!byId.has(match.id)) byId.set(match.id, match);
  for (const row of rss) {
    const match = byId.get(row.id);
    if (!match) byId.set(row.id, row);
    else if (
      row.state === "live" &&
      match.state !== "recent" &&
      !match.teams.some((t) => t.score)
    )
      byId.set(row.id, { ...match, teams: row.teams, state: "live" });
  }
  const order = { live: 0, upcoming: 1, recent: 2 };
  return popularFirst(
    [...byId.values()].sort(
      (a, b) =>
        order[a.state] - order[b.state] ||
        (a.state === "live"
          ? Number(b.teams.some((t) => t.score)) -
            Number(a.teams.some((t) => t.score))
          : 0) ||
        (a.state === "recent" ? -1 : 1) *
          (a.start || "").localeCompare(b.start || ""),
    ),
  );
}

module.exports = { day, parseBoard, panels, mergeFixtures };
