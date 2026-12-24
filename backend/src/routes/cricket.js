const router = require("express").Router();
const { fixtures, scorecard } = require("../utils/feed");

// Cache successful responses and coalesce requests within each warm instance.
// Keep recent data during an outage and always send the original timestamp.
const cache = new Map();
async function cached(key, ttl, load) {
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
      if (old?.value && Date.now() - old.time < 600000) {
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
const list = () =>
  cached("list", 60000, async () => {
    const res = await request(
      "https://www.espncricinfo.com/rss/livescores.xml",
    );
    return fixtures(await res.text());
  });
const detail = (id) =>
  cached(id, 35000, async () => {
    // ESPN routes cricket summaries by event ID. Derive the actual competition
    // from the event's leagues array, never the routing league.
    const res = await request(
      "https://site.api.espn.com/apis/site/v2/sports/cricket/8048/summary?event=" +
        id +
        "&lang=en&region=in",
    );
    return scorecard(await res.json(), id);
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
      res
        .status(503)
        .json({
          success: false,
          message: "Live data is delayed. Please retry shortly.",
        });
    }
  };
}
router.get("/", respond(list));
router.get(
  "/leaders",
  respond(async () => {
    const { matches } = await list();
    const ids = matches.filter((m) => m.state === "live").map((m) => m.id);
    const cards = [];
    const pending = ids.slice(0, 36);
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        while (pending.length) {
          const id = pending.shift();
          try {
            const card = await detail(id);
            if (card.state === "live" && card.innings.length) cards.push(card);
          } catch {
            /* A missing card must not hide the other games. */
          }
        }
      }),
    );
    if (ids.length && !cards.length) throw Error("No live scorecards");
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
      total: ids.length,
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
