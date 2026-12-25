const { XMLParser } = require("fast-xml-parser");

function fixtures(xml) {
  const channel = new XMLParser({ processEntities: false }).parse(xml)?.rss
    ?.channel;
  if (!channel) throw Error("No feed");
  const matches = [];
  for (const row of [channel.item || []].flat()) {
    const id = String(row.guid || row.link).match(/match\/(\d+)\.html/)?.[1];
    const sides = String(row.title)
      .replaceAll("&amp;", "&")
      .split(/\s+v(?:s\.?)?\s+/i);
    if (!id || sides.length !== 2) continue;
    const teams = sides.map((text) => {
      const [name, ...score] = text.trim().split(/\s+(?=\d+(?:\/|\s|$))/);
      return {
        name: name.replace("*", "").trim(),
        score: score.join(" ").replace("*", "").trim(),
        batting: text.includes("*"),
      };
    });
    const state = teams.some((t) => t.batting)
      ? "live"
      : teams.some((t) => t.score)
        ? "recent"
        : "upcoming";
    matches.push({ id, teams, state });
  }
  return { matches, updated: Date.parse(channel.pubDate) || Date.now() };
}

function stats(line) {
  const categories = line.statistics?.categories || [];
  return Object.fromEntries(
    categories.flatMap((c) => c.stats || []).map((s) => [s.name, s.value]),
  );
}

function scorecard(data, id) {
  const { header, gameInfo, rosters = [] } = data;
  const game = header?.competitions?.[0];
  if (String(game?.id) !== id || game.competitors?.length !== 2)
    throw Error("No scorecard");
  const innings = [];
  const teams = game.competitors.map((side) => {
    const { team, linescores = [] } = side;
    const name = team.displayName || team.name;
    for (const line of linescores) {
      // The fielding side has a placeholder row for this period as well.
      if (!line.score && !line.isBatting) continue;
      const figures = stats(line);
      innings.push({
        period: line.period,
        teamId: String(team.id),
        name,
        score: line.score || side.score,
        overs: line.overs,
        runs: line.runs,
        wickets: line.wickets,
        rate: figures.runRate,
        extras: figures.extras,
        batters: [],
        bowlers: [],
      });
    }
    return {
      name,
      abbr: team.abbreviation,
      batting:
        String(team.id) === String(game.status.battingTeamId) &&
        game.status.type.state === "in",
      score:
        linescores
          .map((l) => l.score)
          .filter(Boolean)
          .join(" & ") ||
        side.score ||
        "",
    };
  });
  innings.sort((a, b) => a.period - b.period);
  const players = [];
  for (const side of rosters) {
    for (const player of side.roster || []) {
      if (
        !player.athlete?.id ||
        (player.starter === false &&
          !player.subbedIn &&
          !player.linescores?.length)
      )
        continue;
      const record = {
        id: String(player.athlete.id),
        name: player.athlete.displayName || player.athlete.name,
        team: side.team.displayName || side.team.name,
        active: !!player.active,
      };
      const total = {
        ...record,
        role: player.athlete.position?.name,
        captain: player.captain,
        matches: 1,
        runs: 0,
        balls: 0,
        outs: 0,
        fours: 0,
        sixes: 0,
        wickets: 0,
        deliveries: 0,
        conceded: 0,
        catches: 0,
        stumpings: 0,
      };
      players.push(total);
      for (const period of player.linescores || []) {
        const inn = innings.find((i) => i.period === period.period);
        if (!inn) continue;
        const s = Object.assign(
          {},
          stats(period),
          ...(period.linescores || []).map(stats),
        );
        if (String(side.team.id) === inn.teamId && s.batted) {
          total.runs += +s.runs || 0;
          total.balls += +s.ballsFaced || 0;
          total.outs += +s.outs || 0;
          total.fours += +s.fours || 0;
          total.sixes += +s.sixes || 0;
        } else if (String(side.team.id) !== inn.teamId) {
          total.deliveries += +s.balls || 0;
          total.conceded += +s.conceded || 0;
          total.wickets += +s.wickets || 0;
          total.catches += +s.caught || 0;
          total.stumpings += +s.stumped || 0;
        }
        if (s.batted && String(side.team.id) === inn.teamId)
          inn.batters.push({
            ...record,
            position: s.battingPosition,
            runs: +s.runs || 0,
            balls: +s.ballsFaced || 0,
            fours: +s.fours || 0,
            sixes: +s.sixes || 0,
            rate: s.strikeRate,
            detail: s.dismissalCard,
          });
        if (s.bowled && String(side.team.id) !== inn.teamId)
          inn.bowlers.push({
            ...record,
            position: s.bowlingPosition,
            overs: s.overs,
            balls: +s.balls || 0,
            maidens: +s.maidens || 0,
            runs: +s.conceded || 0,
            wickets: +s.wickets || 0,
            rate: s.economyRate,
          });
      }
    }
  }
  for (const inn of innings)
    for (const rows of [inn.batters, inn.bowlers])
      rows.sort((a, b) => a.position - b.position);
  return {
    id,
    teams,
    innings,
    players,
    series:
      header.season?.type && header.season?.year
        ? header.season.type + "/" + header.season.year
        : null,
    format: game.class?.generalClassCard,
    state:
      { in: "live", pre: "upcoming", post: "recent" }[game.status.type.state] ||
      "recent",
    summary: game.status.summary || game.status.type.description,
    competition: header.leagues?.[0]?.shortName || header.description,
    venue: gameInfo?.venue?.fullName,
    start: game.date,
    description: header.description,
    updated: Date.now(),
  };
}

module.exports = { fixtures, scorecard };
