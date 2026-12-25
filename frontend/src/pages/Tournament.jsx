import { useEffect, useState } from "react";
import { Link, useParams, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, Trophy, Users, ArrowLeft, Search } from "lucide-react";
import { Message } from "./FeedMessage";
import { useFeed } from "./useFeed";
import { API_BASE_URL } from "../services/api";

// Editions stay explicitly dated. The daily panels add current tours automatically.
const featured = [
  ["8048/2026", "IPL", "Indian Premier League"],
  ["8044/2026", "BBL", "Big Bash League"],
  ["8604/2026", "T20 World Cup", "ICC Men’s T20 World Cup"],
  ["19430/2025", "WTC", "World Test Championship"],
  ["21282/2026", "WPL", "Women’s Premier League"],
  ["8634/2026", "Women’s T20 WC", "ICC Women’s T20 World Cup"],
  ["8679/2026", "PSL", "Pakistan Super League"],
  ["21284/2026", "WBBL", "Women’s Big Bash League"],
  ["8037/2025", "Champions Trophy", "ICC Champions Trophy"],
  ["8039/2023", "World Cup", "ICC Men’s ODI World Cup"],
  ["8584/2025", "Women’s World Cup", "ICC Women’s ODI World Cup"],
  ["20957/2025", "Asia Cup", "Men’s T20 Asia Cup"],
  ["8368/2026", "U19 World Cup", "ICC Men’s Under-19 World Cup"],
  ["20921/2026", "ILT20", "International League T20"],
  ["8623/2026", "CPL", "Caribbean Premier League"],
  ["21266/2026", "MLC", "Major League Cricket"],
  ["8653/2025", "BPL", "Bangladesh Premier League"],
  ["21275/2025", "SA20", "South Africa T20 League"],
  ["8053/2026", "T20 Blast", "Vitality Blast Men"],
  ["8890/2026", "Vijay Hazare", "Vijay Hazare Trophy"],
  ["8661/2026", "SMAT", "Syed Mushtaq Ali Trophy"],
  ["8050/2026", "Ranji", "Ranji Trophy"],
];
export function SeriesRail() {
  return (
    <div className="ct-rail">
      <Link to="/tournaments">
        <Trophy size={15} />
        Tournaments <ChevronRight size={14} />
      </Link>
      {featured.slice(0, 6).map(([path, short, name]) => (
        <Link key={path} title={name} to={"/tournaments/" + path}>
          {short} <small>{path.split("/")[1]}</small>
        </Link>
      ))}
    </div>
  );
}
export function PlayerLink({ player, scope }) {
  if (String(player.id).startsWith("cb-"))
    return player.profile ? (
      <a
        className="ct-person"
        target="_blank"
        rel="noreferrer"
        href={player.profile}
      >
        {player.name} ↗
      </a>
    ) : (
      player.name
    );
  return player.id ? (
    <Link
      className="ct-person"
      to={"/player/" + player.id}
      state={{ player, scope }}
    >
      {player.name}
    </Link>
  ) : (
    player.name
  );
}
function Directory() {
  const [input, set] = useState("");
  const [query, search] = useState("");
  useEffect(() => {
    const t = setTimeout(() => search(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);
  const feed = useFeed(
    query.length >= 2 ? "/players?q=" + encodeURIComponent(query) : null,
  );
  return (
    <section className="ct-directory ct-panel">
      <h2>
        <Users size={19} />
        Player search
      </h2>
      <label>
        <Search size={16} />
        <input
          value={input}
          onChange={(e) => set(e.target.value)}
          maxLength={60}
          placeholder="Search career records by surname"
          aria-label="Player surname"
        />
      </label>
      {query.length >= 2 && (
        <Message feed={feed}>
          {feed.data?.players.length ? (
            <>
              <div className="ct-searchresults">
                {feed.data.players.map((p) => (
                  <div key={p.id}>
                    <PlayerLink player={p} />
                    <small>
                      {p.first.slice(0, 4)}–{p.last.slice(0, 4)} · {p.matches}{" "}
                      matches
                    </small>
                  </div>
                ))}
              </div>
              {feed.data.total > 30 && (
                <p className="ct-sub">
                  Showing the 30 players with the most appearances. Narrow your
                  search.
                </p>
              )}
            </>
          ) : (
            <p className="ct-sub">
              No archived player found. Try a surname or open a match lineup.
            </p>
          )}
        </Message>
      )}
    </section>
  );
}
export function Tournaments() {
  const [query, search] = useState("");
  const filtered = featured.filter((entry) =>
    entry.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const feed = useFeed("");
  const today = new Map();
  for (const m of feed.data?.matches || []) {
    if (!m.series) continue;
    const entry = today.get(m.series) || {
      title: m.competition,
      live: 0,
      count: 0,
    };
    entry.count++;
    if (m.state === "live") entry.live++;
    today.set(m.series, entry);
  }
  return (
    <>
      <div className="ct-title">
        <h1>Tournaments</h1>
      </div>
      <Directory />
      <div className="ct-tools">
        <h2>Major competitions</h2>
        <label>
          <Search size={16} />
          <input
            placeholder="Find a tournament"
            aria-label="Find a tournament"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {!filtered.length && (
        <p className="ct-sub">
          No featured competition found. Try the current series below.
        </p>
      )}
      <div className="ct-grid">
        {filtered.map(([path, short, title]) => (
          <Link
            key={path}
            to={"/tournaments/" + path}
            className="ct-panel ct-season"
          >
            <div className="ct-line">
              <b>{short}</b>
              <small>{path.split("/")[1]} season</small>
            </div>
            <strong>{title}</strong>
            <div className="ct-more">
              Fixtures &amp; player stats <ChevronRight size={15} />
            </div>
          </Link>
        ))}
      </div>
      <h2 className="ct-section">Around the grounds</h2>
      <p className="ct-sub">
        Series on the schedule yesterday, today and tomorrow.
      </p>
      <Message feed={feed}>
        <div className="ct-grid">
          {Array.from(today, ([path, c]) => (
            <Link
              className="ct-panel ct-season"
              key={path}
              to={"/tournaments/" + path}
            >
              <strong>{c.title}</strong>
              <div className="ct-more">
                {c.live ? c.live + " live" : c.count + " on the schedule"}{" "}
                <ChevronRight size={15} />
              </div>
            </Link>
          ))}
        </div>
      </Message>
    </>
  );
}
const rate = (runs, denominator, scale = 1) =>
  denominator ? ((scale * runs) / denominator).toFixed(2) : "—";
const batting = [
  ["Mat", (p) => p.matches],
  ["Runs", (p) => p.runs],
  ["Balls", (p) => p.balls],
  ["Avg", (p) => rate(p.runs, p.outs)],
  ["SR", (p) => rate(p.runs, p.balls, 100)],
  ["4s", (p) => p.fours],
  ["6s", (p) => p.sixes],
];
const bowling = [
  ["Mat", (p) => p.matches],
  ["Wkts", (p) => p.wickets],
  ["Balls", (p) => p.deliveries],
  ["Runs", (p) => p.conceded],
  ["Avg", (p) => rate(p.conceded, p.wickets)],
  ["Econ", (p) => rate(p.conceded, p.deliveries, 6)],
  ["SR", (p) => rate(p.deliveries, p.wickets)],
];
const fielding = [
  ["Mat", (p) => p.matches],
  ["Catches", (p) => p.catches],
  ["Stumpings", (p) => p.stumpings],
];
function StatsTable({ rows, columns, heading, scope }) {
  return (
    <div className="ct-scroll">
      <table className="ct-table ct-stats">
        <thead>
          <tr>
            <th>{heading}</th>
            {columns.map(([title]) => (
              <th key={title}>{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id || p.label}>
              <td>
                {p.label || (
                  <>
                    <PlayerLink player={p} scope={scope} />
                    <small>{p.team}</small>
                  </>
                )}
              </td>
              {columns.map(([title, value]) => (
                <td key={title}>{value(p)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function mergePages(rows) {
  const all = new Map();
  for (const p of rows) {
    if (!all.has(p.id)) {
      all.set(p.id, { ...p });
      continue;
    }
    const target = all.get(p.id);
    for (const k of [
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
    ])
      target[k] += p[k];
    if (p.name.length > target.name.length) target.name = p.name;
  }
  return [...all.values()];
}
function usePlayerPages(series) {
  const [state, set] = useState({});
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function update() {
      let next = 0,
        available = 0,
        stale = false;
      const rows = [];
      try {
        do {
          const response = await fetch(
            API_BASE_URL + "/api/cricket/series/" + series + "/players/" + next,
            {
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(30000),
              ]),
            },
          );
          const result = await response.json();
          if (!result.success) throw Error();
          if (controller.signal.aborted) return;
          rows.push(...result.players);
          available += result.available;
          next = result.next;
          stale ||= result.stale;
          set({
            series,
            data: {
              players: mergePages(rows),
              available,
              total: result.total,
              next,
              stale,
            },
          });
        } while (next !== null);
      } catch {
        if (!controller.signal.aborted)
          set((old) => ({
            ...old,
            series,
            error: true,
            data: old.series === series ? old.data : null,
          }));
      }
      if (!controller.signal.aborted) timer = setTimeout(update, 120000);
    }
    update();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [series, revision]);
  return {
    ...(state.series === series ? state : {}),
    retry: () => refresh((n) => n + 1),
  };
}
function Credit() {
  return (
    <p className="ct-credit">
      Contains information from <a href="https://cricsheet.org/">Cricsheet</a>{" "}
      under the{" "}
      <a href="https://opendatacommons.org/licenses/by/1-0/">
        ODC Attribution License v1.0
      </a>
      . Records include covered matches only.
    </p>
  );
}
export function PlayerStats({ series, name }) {
  const feed = usePlayerPages(series);
  const [mode, select] = useState("Batting");
  const [team, filter] = useState("");
  const [q, search] = useState("");
  const players = feed.data?.players || [];
  const teams = [...new Set(players.map((p) => p.team))].sort();
  const sort =
    mode === "Batting"
      ? (a, b) => b.runs - a.runs || a.balls - b.balls
      : mode === "Bowling"
        ? (a, b) => b.wickets - a.wickets || a.conceded - b.conceded
        : (a, b) => b.catches + b.stumpings - a.catches - a.stumpings;
  const words = q.trim().toLowerCase().split(/\s+/);
  const rows = players
    .filter(
      (p) =>
        (!team || p.team === team) &&
        (p.name.toLowerCase().includes(q.trim().toLowerCase()) ||
          (words.length > 1 &&
            p.name.toLowerCase() === words[0][0] + " " + words.at(-1))),
    )
    .sort(sort);
  return (
    <Message feed={feed}>
      {feed.data && (
        <>
          <div className="ct-tools">
            <div className="ct-filter">
              {["Batting", "Bowling", "Fielding"].map((v) => (
                <button
                  key={v}
                  aria-pressed={mode === v}
                  onClick={() => select(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <select
              value={team}
              onChange={(e) => filter(e.target.value)}
              className="ct-select"
              aria-label="Team"
            >
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <label>
              <Search size={16} />
              <input
                placeholder="Player name"
                aria-label="Player name"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <p className="ct-sub" role="status">
            {rows.length} players · Figures from {feed.data.available} of{" "}
            {feed.data.total} started matches.{" "}
            {feed.data.next !== null
              ? "Loading more scorecards…"
              : feed.data.available < feed.data.total
                ? "Some scorecards are unavailable."
                : ""}{" "}
            Select a name for career stats.
          </p>
          {rows.length ? (
            <section className="ct-panel">
              <StatsTable
                rows={rows}
                heading="Player"
                columns={
                  mode === "Batting"
                    ? batting
                    : mode === "Bowling"
                      ? bowling
                      : fielding
                }
                scope={name}
              />
            </section>
          ) : (
            <p className="ct-empty">
              {players.length
                ? "No players match these filters."
                : "Waiting for published player figures."}
            </p>
          )}
          <Credit />
        </>
      )}
    </Message>
  );
}
export function PlayerPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { state } = useLocation();
  const selected = state?.player;
  const feed = useFeed("/player/" + id);
  const profile = useFeed("/bio/" + id);
  const bio = profile.data;
  const player = feed.data?.player;
  const name = bio?.name || selected?.name || player?.name;
  const rows = Object.entries(player?.formats || {}).map(([label, stats]) => ({
    label,
    ...stats,
  }));
  return (
    <>
      <section className="ct-panel ct-detail ct-profile">
        {selected && (
          <button className="ct-back" onClick={() => nav(-1)}>
            <ArrowLeft size={14} />
            Back to {state.scope || "scorecard"}
          </button>
        )}
        <h1>{name || "Player profile"}</h1>
        <p>
          {[selected?.team, bio?.role || selected?.role, bio?.bat, bio?.bowl]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {state?.scope && selected && (
          <>
            <h2>{state.scope} figures</h2>
            <div className="ct-numbers">
              {[
                [selected.matches, "Matches"],
                [selected.runs, "Runs"],
                [selected.wickets, "Wickets"],
                [selected.catches, "Catches"],
                [rate(selected.runs, selected.balls, 100), "Batting SR"],
                [rate(selected.conceded, selected.deliveries, 6), "Economy"],
              ].map(([val, key]) => (
                <div key={key}>
                  <small>{key}</small>
                  <b>{val}</b>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
      <h2>Career stats</h2>
      <Message feed={feed}>
        {player ? (
          <>
            <p className="ct-sub">
              Recorded appearances from {player.first} to {player.last}. Archive
              through {feed.data.through}. Some matches are missing, so totals
              can differ from official records. T20 excludes T20Is.
            </p>
            {[
              [batting, "Batting"],
              [bowling, "Bowling"],
              [fielding, "Fielding"],
            ].map(([columns, title]) => (
              <section key={title} className="ct-panel ct-career">
                <h3>{title}</h3>
                <StatsTable rows={rows} columns={columns} heading="Format" />
              </section>
            ))}
          </>
        ) : (
          <p className="ct-sub">
            This player has no linked career record in the archive yet. Check
            the ESPNcricinfo profile for other figures.
          </p>
        )}
        <Credit />
      </Message>
      <a
        className="ct-source"
        href={"https://www.espncricinfo.com/ci/content/player/" + id + ".html"}
        target="_blank"
        rel="noreferrer"
      >
        ESPNcricinfo profile ↗
      </a>
    </>
  );
}
