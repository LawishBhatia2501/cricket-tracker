// Extract public cricket facts from the score page's JSON payloads. Never
// evaluate page scripts or fetch a URL supplied by a client or by page markup.
function* records(html) {
  const chunks = [];
  for (const tag of html.matchAll(
    /<script[^>]*>self\.__next_f\.push\(([^<]+?)\)<\/script>/g,
  )) {
    try {
      const [type, text] = JSON.parse(tag[1]);
      if (type === 1 && typeof text === "string") chunks.push(text);
    } catch {
      continue;
    }
  }
  // A record may span scripts. Text records carry a hexadecimal byte length
  // instead of a newline, so the next JSON record can start on the same line.
  const bytes = Buffer.from(chunks.join(""));
  let start = 0;
  while (start < bytes.length) {
    const header = bytes
      .toString("ascii", start, start + 32)
      .match(/^[a-f0-9]+:T([a-f0-9]+),/i);
    if (header) {
      start += header[0].length + parseInt(header[1], 16);
      continue;
    }
    const end = bytes.indexOf(10, start);
    yield bytes.toString("utf8", start, end < 0 ? bytes.length : end);
    if (end < 0) break;
    start = end + 1;
  }
}
function findRecord(html, key) {
  for (const line of records(html)) {
    if (!line.includes(key)) continue;
    let value;
    try {
      value = JSON.parse(line.slice(line.indexOf(":") + 1));
    } catch {
      continue;
    }
    const queue = [value];
    while (queue.length) {
      const row = queue.pop();
      if (!row || typeof row !== "object") continue;
      if (
        Object.hasOwn(row, key) &&
        (key !== "matches" || row.pageType === "live")
      )
        return row;
      for (const item of Object.values(row)) queue.push(item);
    }
  }
  throw Error("Secondary data unavailable");
}
function payload(html, key) {
  return findRecord(html, key)[key];
}
function liveGames(html) {
  return payload(html, "matches")
    .flatMap((section) =>
      (section.seriesMatches || []).flatMap(
        (s) => s.seriesAdWrapper?.matches || [],
      ),
    )
    .map((m) => m.matchInfo)
    .filter((m) => m && /^\d{4,9}$/.test(m.matchId));
}
const normalize = (s) => String(s).toLowerCase().trim();
function lookup(match, games) {
  const teams = match.teams.map((t) => normalize(t.name)).sort();
  const matches = games.filter((g) => {
    const observed = [
      normalize(g.team1?.teamName),
      normalize(g.team2?.teamName),
    ].sort();
    return (
      teams[0] === observed[0] &&
      teams[1] === observed[1] &&
      Math.abs(Date.parse(match.start) - Number(g.startDate)) <= 30 * 60000
    );
  });
  return matches.length === 1 ? matches[0].matchId : null;
}
function parseSecondary(html, id) {
  const data = payload(html, "scorecardApiData");
  if (String(data.matchHeader?.matchId) !== String(id))
    throw Error("Wrong event");
  const links = new Map(
    [...html.matchAll(/href="(\/profiles\/(\d+)\/[a-z0-9-]+)"/g)].map((m) => [
      m[2],
      "https://www.cricbuzz.com" + m[1],
    ]),
  );
  const player = (pid, name, team) => ({
    id: "cb-" + pid,
    name,
    team,
    profile: links.get(String(pid)),
  });
  const innings = [];
  for (const line of data.scoreCard || []) {
    const {
      batTeamDetails: bat,
      bowlTeamDetails: bowl,
      scoreDetails: score,
    } = line;
    if (
      String(line.matchId) !== String(id) ||
      !bat ||
      !bowl ||
      !Number.isFinite(score?.runs)
    )
      continue;
    const batters = Object.values(bat.batsmenData || {})
      .filter((b) => b.outDesc || b.balls || b.runs)
      .map((b) => ({
        ...player(b.batId, b.batName, bat.batTeamName),
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        rate: b.strikeRate,
        detail: b.outDesc,
      }));
    const bowlers = Object.values(bowl.bowlersData || {}).map((b) => ({
      ...player(b.bowlerId, b.bowlName, bowl.bowlTeamName),
      overs: b.overs,
      balls: b.balls,
      maidens: b.maidens,
      runs: b.runs,
      wickets: b.wickets,
      rate: b.economy,
    }));
    innings.push({
      period: line.inningsId,
      name: bat.batTeamName,
      score: score.runs + "/" + score.wickets,
      overs: score.overs,
      rate: score.runRate,
      extras: line.extrasData?.total,
      batters,
      bowlers,
    });
  }
  if (!innings.length) throw Error("Empty backup scorecard");
  innings.sort((a, b) => a.period - b.period);
  return {
    innings,
    complete: data.isMatchComplete || data.matchComplete,
    summary: data.status,
    source: "https://www.cricbuzz.com/live-cricket-scorecard/" + id,
  };
}
function supplement(match, extra, includeFigures) {
  const { innings, complete, summary, source } = extra;
  if (
    !innings.every((i) =>
      match.teams.some((t) => normalize(t.name) === normalize(i.name)),
    )
  )
    return match;
  const teams = match.teams.map((team) => {
    const scores = innings.filter(
      (i) => normalize(i.name) === normalize(team.name),
    );
    return {
      ...team,
      score: scores.map((i) => i.score).join(" & ") || team.score,
      batting: !complete && scores.includes(innings.at(-1)),
    };
  });
  const last = innings.at(-1);
  return {
    ...match,
    source,
    teams,
    state: complete ? "recent" : "live",
    summary: complete ? summary : last.overs + " overs",
    ...(includeFigures ? { innings } : {}),
  };
}
const categories = {
  batting: "batsmen",
  bowling: "bowlers",
  "all-rounder": "allrounders",
};
function playerRankings(html, division, role) {
  const { gender, categoryType, formatTypesData } = findRecord(
    html,
    "formatTypesData",
  );
  if (gender !== division || categoryType !== categories[role])
    throw Error("Unexpected ICC table");
  const formats = {};
  for (const format of division === "men"
    ? ["test", "odi", "t20"]
    : ["odi", "t20"]) {
    const rows = (formatTypesData[format]?.rank || [])
      .filter(
        (p) =>
          /^\d{1,9}$/.test(p?.id) &&
          typeof p.name === "string" &&
          p.name.trim() &&
          typeof p.country === "string" &&
          p.country.trim() &&
          /^(?:[1-9]|10)$/.test(p.rank) &&
          /^[1-9]\d{0,3}$/.test(p.rating),
      )
      .map((p) => ({
        id: String(p.id),
        rank: Number(p.rank),
        name: p.name.trim(),
        country: p.country.trim(),
        rating: Number(p.rating),
      }))
      .sort((a, b) => a.rank - b.rank);
    // Preserve shared ranks, including ties at tenth place.
    if (
      rows.length < 10 ||
      rows[0].rank !== 1 ||
      new Set(rows.map((p) => p.id)).size !== rows.length
    )
      throw Error("Incomplete ICC table");
    formats[format === "t20" ? "t20i" : format] = rows;
  }
  return formats;
}
module.exports = {
  playerRankings,
  liveGames,
  lookup,
  parseSecondary,
  supplement,
};
