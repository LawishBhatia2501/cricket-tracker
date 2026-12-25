const router = require("express").Router();
const {
  playerRankings,
  liveGames,
  lookup,
  parseSecondary,
  supplement,
} = require("../utils/secondary");
const savedRankings = require("../../data/rankings.json");
const { fixtures, scorecard } = require("../utils/feed");

const { day, parseBoard, panels, mergeFixtures } = require("../utils/schedule");
const { career, seriesStats, searchPlayers } = require("../utils/players");
const base = "https://site.api.espn.com/apis/site/v2/sports/cricket";
const web = "https://site.web.api.espn.com/apis/site/v2/sports/cricket";

// Cache successful responses and coalesce requests within each warm instance.
// Keep recent data during an outage and always send the original timestamp.
const cache = new Map();
async function cached(key, ttl, load, maxAge = 600000) {
  const old = cache.get(key);
  if (old?.pending) return old.pending;
  if (old && Date.now() - old.time < ttl) return old.value;
  const pending = load()
    .then((value) => {
      cache.set(key, { value, time: Date.now() });
      return value;
    })
    .catch((error) => {
      cache.delete(key);
      if (old?.value && Date.now() - old.time < maxAge) {
        cache.set(key, old);
        return { ...old.value, stale: true };
      }
      throw error;
    });
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  cache.set(key, { pending });
  return pending;
}
async function request(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8500) });
  if (!response.ok) throw Error("Feed status " + response.status);
  return response;
}
async function json(url) {
  return (await request(url)).json();
}
const panel = (date) =>
  cached("day:" + date, 45000, async () => {
    const query = "/scorepanel?dates=" + date.replaceAll("-", "");
    const matches = await json(base + query)
      .then(panels)
      .catch(() => json(web + query + "&lang=en&region=in").then(panels));
    return { matches, updated: Date.now() };
  });
const rss = () =>
  cached("rss", 60000, async () =>
    fixtures(
      await (
        await request("https://www.espncricinfo.com/rss/livescores.xml")
      ).text(),
    ),
  );

// Only try a secondary scorecard when the primary provider reports live play
// without totals. Keep the original fixture if matching or retrieval fails.
async function fillScore(match, details = false) {
  if (
    match.state !== "live" ||
    match.teams.some((t) => t.score) ||
    !match.start
  )
    return match;
  const page = async (path) => {
    const response = await fetch("https://www.cricbuzz.com/" + path, {
      signal: AbortSignal.timeout(3200),
    });
    if (!response.ok) throw Error("Secondary status " + response.status);
    return response.text();
  };
  try {
    const games = await cached("secondary-live", 35000, async () => ({
      games: liveGames(await page("cricket-match/live-scores")),
    }));
    const id = lookup(match, games.games);
    if (!id) return match;
    const extra = await cached("secondary:" + id, 30000, async () =>
      parseSecondary(await page("live-cricket-scorecard/" + id), id),
    );
    if (extra.stale || games.stale) return match;
    return supplement(match, extra, details);
  } catch {
    return match;
  }
}
async function completeSchedule(boards, backup) {
  const input = boards.flat();
  const missing = input
    .filter((m) => m.state === "live" && !m.teams.some((t) => t.score))
    .slice(0, 6);
  const filled = new Map(
    (await Promise.all(missing.map((m) => fillScore(m)))).map((m) => [m.id, m]),
  );
  return mergeFixtures([input.map((m) => filled.get(m.id) || m)], backup);
}
async function list(date) {
  const now = Date.now(),
    today = day(now);
  const dates = date
    ? [date]
    : [today, day(now - 86400000), day(now + 86400000)];
  const sources = dates.map(panel);
  if (!date || date === today) sources.push(rss());
  const results = await Promise.allSettled(sources);
  const boards = results.slice(0, dates.length).map((r) => r.value);
  const backup = results[dates.length]?.value;
  const matches = await completeSchedule(
    boards.map((b) => b?.matches || []),
    backup?.matches,
  );
  if (!matches.length && (!date || !boards[0]))
    throw Error("Schedule unavailable");
  return {
    matches,
    updated: boards[0]?.updated || backup?.updated || now,
    stale: boards.some((b) => !b || b.stale),
    today,
  };
}
const detail = (id) =>
  cached(id, 35000, async () => {
    const path = "/8048/summary?event=" + id + "&lang=en&region=in";
    const card = await json(base + path)
      .then((d) => scorecard(d, id))
      .catch(() => json(web + path).then((d) => scorecard(d, id)));
    return fillScore(card, true);
  });
const series = (id, year) =>
  cached("series:" + id + "/" + year, 60000, async () => {
    const query =
      "/" +
      id +
      "/scoreboard?contentorigin=espn&lang=en&limit=300&region=us&season=" +
      year +
      "&section=cricinfo&sort=events%3Aasc&tz=America%2FNew_York";
    const parse = (data) => {
      const league = data.leagues?.[0];
      const matches = parseBoard(data, id, year);
      if (String(league?.id) !== id || !matches.length)
        throw Error("No season");
      return {
        name: league.name || matches[0].competition,
        partial: data.events.length > matches.length,
        year,
        matches,
        updated: Date.now(),
      };
    };
    try {
      const result = await json(web + query)
        .then(parse)
        .catch(() => json(base + query).then(parse));
      result.matches = await completeSchedule([result.matches]);
      return result;
    } catch {
      // Some small competitions are available in the daily panels only.
      const feed = await list();
      const matches = feed.matches.filter((m) => m.series === id + "/" + year);
      if (!matches.length) throw Error("No tournament schedule");
      return {
        name: matches[0].competition,
        year,
        matches,
        partial: true,
        updated: feed.updated,
      };
    }
  });
function respond(load) {
  return async (req, res) => {
    try {
      const result = await load(req);
      res.set(
        "Cache-Control",
        "public, max-age=10, s-maxage=30, stale-while-revalidate=30",
      );
      res.json({ success: true, ...result });
    } catch (error) {
      console.warn("Cricket feed", error.message);
      res.status(503).json({
        success: false,
        message: "Live data is delayed. Please retry shortly.",
      });
    }
  };
}
router.get(
  "/",
  respond(() => list()),
);
router.get(
  "/day/:date",
  (req, res, next) => {
    const date = req.params.date;
    if (
      !/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      day(date) !== date
    )
      return res.status(400).json({ success: false, message: "Invalid date" });
    next();
  },
  respond((req) => list(req.params.date)),
);
const seasonPath = "/series/:league(\\d{3,9})/:year(20\\d{2})";
router.get(
  seasonPath,
  respond(({ params }) => series(params.league, params.year)),
);
router.get(
  seasonPath + "/players/:offset(\\d{1,3})",
  respond(async ({ params }) =>
    seriesStats(
      await series(params.league, params.year),
      Number(params.offset),
      detail,
    ),
  ),
);
router.get(
  "/players",
  respond((req) => searchPlayers(req.query.q)),
);
router.get(
  "/bio/:id(\\d{1,9})",
  respond(({ params: { id } }) =>
    cached("bio:" + id, 3600000, async () => {
      const { athlete } = await json(
        "https://site.web.api.espn.com/apis/common/v3/sports/cricket/8048/athletes/" +
          id,
      );
      if (String(athlete?.id) !== id) throw Error("No athlete");
      return {
        name: athlete.displayName,
        role: athlete.position?.name,
        bat: athlete.batStyle?.[0]?.description,
        bowl: athlete.bowlStyle?.[0]?.description,
      };
    }),
  ),
);
router.get(
  "/player/:id(\\d{1,9})",
  respond(({ params }) => career(params.id)),
);
router.get(
  "/rankings/:division(men|women)/:role(batting|bowling|all-rounder)",
  respond(async ({ params: { division, role } }) => {
    const key = division + "/" + role;
    const source = "https://www.cricbuzz.com/cricket-stats/icc-rankings/" + key;
    const data = await cached(
      "rankings:" + key,
      3600000,
      async () => {
        const page = await (await request(source)).text();
        return {
          formats: playerRankings(page, division, role),
          updated: Date.now(),
        };
      },
      7 * 86400000,
    ).catch(() => ({ ...savedRankings[key], stale: true }));
    return { ...data, source };
  }),
);
router.get(
  "/leaders",
  respond(async () => {
    const { matches } = await list();
    const live = matches.filter((m) => m.state === "live");
    const recent = matches
      .filter((m) => m.state === "recent" && m.teams.some((t) => t.score))
      .slice(0, 6);
    let scope = live.length ? "live" : "recent";
    const ids = (live.length ? live : recent).map((m) => m.id);
    const cards = [];
    const pending = ids.slice(0, 36);
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        while (pending.length) {
          const id = pending.shift();
          try {
            const card = await detail(id);
            if (
              card.state === scope &&
              card.innings.some((i) => i.batters.length)
            )
              cards.push(card);
          } catch {
            /* A missing card must not hide the other games. */
          }
        }
      }),
    );
    if (live.length && !cards.length && recent.length) {
      scope = "recent";
      const fallback = await Promise.allSettled(
        recent.map((m) => detail(m.id)),
      );
      cards.push(
        ...fallback
          .map((r) => r.value)
          .filter(
            (c) =>
              c?.state === "recent" && c.innings.some((i) => i.batters.length),
          ),
      );
    }
    const entries = cards.flatMap((card) =>
      card.innings.map((i) => ({ ...i, id: card.id })),
    );
    const rank = (field, sort) =>
      entries
        .flatMap((i) =>
          i[field].map((p) => ({ ...p, matchId: i.id, period: i.period })),
        )
        .sort(sort)
        .slice(0, 25);
    return {
      batters: rank("batters", (a, b) => b.runs - a.runs || a.balls - b.balls),
      bowlers: rank(
        "bowlers",
        (a, b) => b.wickets - a.wickets || a.runs - b.runs,
      ),
      available: cards.length,
      total: scope === "live" ? ids.length : recent.length,
      scope,
      stale: cards.some((c) => c.stale),
      updated: Math.min(Date.now(), ...cards.map((c) => c.updated)),
    };
  }),
);
router.get(
  "/:id(\\d{5,9})",
  respond((req) => detail(req.params.id)),
);
module.exports = router;
