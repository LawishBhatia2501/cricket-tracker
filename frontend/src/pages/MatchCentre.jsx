import { useEffect, useState } from "react";
import { Link, NavLink, useParams, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Plus,
  Trophy,
  Radio,
  Star,
  Search,
  RefreshCw,
  CircleUserRound,
  MapPin,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useActiveGroup } from "../context/ActiveGroupContext";
import { API_BASE_URL } from "../services/api";
import "./centre.css";

const labels = {
  all: "All",
  live: "Live",
  upcoming: "Upcoming",
  recent: "Recent",
  saved: "Saved",
};
const stamp = (value) =>
  new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
function useFeed(path) {
  const [state, set] = useState({});
  const [seed, change] = useState(0);
  useEffect(() => {
    if (path === null) return;
    let timer,
      stopped = false;
    const controller = new AbortController();
    async function update() {
      try {
        const response = await fetch(API_BASE_URL + "/api/cricket" + path, {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(35000),
          ]),
        });
        const result = await response.json();
        if (!result.success) throw Error();
        if (!stopped) set({ path, data: result });
      } catch {
        if (!stopped)
          set((old) => ({
            path,
            data: old.path === path ? old.data : null,
            error: true,
          }));
      }
      if (!stopped) timer = setTimeout(update, path === "" ? 65000 : 45000);
    }
    update();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, seed]);
  return {
    ...(state.path === path ? state : {}),
    retry: () => change((n) => n + 1),
  };
}
function Message({ feed, children }) {
  if (feed.error && !feed.data)
    return (
      <div className="ct-empty" role="alert">
        Scores are delayed. <button onClick={feed.retry}>Retry</button>
      </div>
    );
  if (!feed.data)
    return (
      <div className="ct-empty" role="status">
        <RefreshCw className="animate-spin" size={18} /> Loading scores…
      </div>
    );
  return (
    <>
      {(feed.error || feed.data.stale) && (
        <p className="ct-alert">
          Showing the last available scores.{" "}
          <button onClick={feed.retry}>Retry</button>
        </p>
      )}
      {children}
    </>
  );
}
function Header() {
  const { isAuthenticated, user } = useAuth();
  return (
    <header className="ct-head">
      <div className="ct-wrap">
        <Link className="ct-logo" to="/">
          <img src="/ball.svg" alt="" />
          CRIC<span>TRACK</span>
        </Link>
        <nav>
          <NavLink to="/" end>
            <Radio size={17} />
            Live scores
          </NavLink>
          <NavLink to="/leaders">
            <Trophy size={16} />
            Leaderboards
          </NavLink>
          <Link to="/view">My matches</Link>
        </nav>
        <div className="ct-actions">
          <Link className="ct-primary" to="/quick">
            <Plus size={17} />
            Score a match
          </Link>
          <Link
            to={isAuthenticated ? "/profile" : "/login"}
            aria-label={isAuthenticated ? "Profile" : "Sign in"}
          >
            <CircleUserRound size={21} />
            <span>
              {isAuthenticated ? user?.name?.split(" ")[0] : "Sign in"}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
function Mark({ name }) {
  const words = name
    .replace(/[^a-zA-Z ]/g, "")
    .trim()
    .split(/\s+/);
  const code = (
    words.length > 1 ? words.map((w) => w[0]).join("") : words[0]
  ).slice(0, 3);
  const hue = [210, 155, 266, 29, 342, 191, 226, 6, 304][
    Array.from(name).reduce((s, c) => s + c.charCodeAt(0), 0) % 9
  ];
  return (
    <span className="ct-crest" style={{ "--hue": hue }} aria-hidden="true">
      {code.toUpperCase()}
    </span>
  );
}
function State({ state }) {
  return (
    <span className={"ct-state " + state}>
      {state === "live" && <i />}
      {labels[state]}
    </span>
  );
}
function Lead({ match }) {
  const feed = useFeed(match ? "/" + match.id : null);
  if (!match) return null;
  const card = feed.data || match;
  const current = card.innings?.at(-1);
  return (
    <Link className="ct-hero" to={"/match/" + match.id}>
      <div className="ct-line">
        <State state={card.state} />
        <span>{card.competition || "Featured match"}</span>
      </div>
      <div className="ct-score">
        {card.teams.map((t) => (
          <div key={t.name}>
            <Mark name={t.name} />
            <strong>{t.name}</strong>
            <b>{t.score?.split(" (")[0] || "—"}</b>
            {t.batting && <i />}
          </div>
        ))}
      </div>
      <div className="ct-situation">
        {current ? (
          <>
            <strong>{current.overs} overs</strong>
            {current.rate != null && (
              <span>CRR {Number(current.rate).toFixed(2)}</span>
            )}
          </>
        ) : (
          card.summary || "Match centre"
        )}
      </div>
      <div className="ct-bottom">
        <span>
          View scorecard <ArrowRight size={16} />
        </span>
        {card.venue && (
          <small>
            <MapPin size={13} />
            {card.venue}
          </small>
        )}
      </div>
    </Link>
  );
}
function Rankings({ compact = false, card }) {
  const [mode, choose] = useState("batters");
  const feed = useFeed(card ? null : "/leaders");
  const batting = mode === "batters";
  const local = card?.innings
    .flatMap((i) => i[mode].map((p) => ({ ...p, period: i.period })))
    .sort((a, b) =>
      batting
        ? b.runs - a.runs || a.balls - b.balls
        : b.wickets - a.wickets || a.runs - b.runs,
    );
  const rows = local || feed.data?.[mode] || [];
  return (
    <section className={"ct-panel ct-leaders " + (compact ? "mini" : "")}>
      <div className="ct-line">
        <h2>
          <Trophy size={19} />
          {card
            ? "Match leaders"
            : compact
              ? "Live leaders"
              : "Live leaderboards"}
        </h2>
        {compact && (
          <Link to="/leaders">
            View all <ChevronRight size={14} />
          </Link>
        )}
      </div>
      <div className="ct-segment">
        {["batters", "bowlers"].map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>
            {m === "batters" ? "Most runs" : "Most wickets"}
          </button>
        ))}
      </div>
      <Message feed={card ? { data: card } : feed}>
        {!compact && !card && (
          <p className="ct-sub">
            Individual innings from {feed.data?.available} of {feed.data?.total}{" "}
            live matches with published figures. Select a player to see the
            scorecard.
          </p>
        )}
        {!rows.length ? (
          <div className="ct-empty">No live figures yet.</div>
        ) : (
          rows.slice(0, compact ? 4 : 25).map((p, i) => {
            const Tag = card ? "div" : Link;
            return (
              <Tag
                key={[p.matchId, p.period, p.id].join("-")}
                {...(card ? {} : { to: "/match/" + p.matchId })}
                className="ct-rank"
              >
                <small>{String(i + 1).padStart(2, "0")}</small>
                <Mark name={p.team || "XI"} />
                <div>
                  <strong>{p.name}</strong>
                  <span>
                    {p.team}
                    {!compact && " · Innings " + p.period}
                  </span>
                </div>
                {!compact && (
                  <span>{batting ? p.balls + " balls" : p.overs + " ov"}</span>
                )}
                <b>
                  {batting ? p.runs : p.wickets}
                  <small>{batting ? "runs" : "wkts"}</small>
                </b>
              </Tag>
            );
          })
        )}
      </Message>
    </section>
  );
}
function Fixture({ match, saved, toggle }) {
  return (
    <article className="ct-panel ct-card">
      <Link to={"/match/" + match.id}>
        <State state={match.state} />
        {match.teams.map((t) => (
          <div className="ct-team" key={t.name}>
            <Mark name={t.name} />
            <strong>{t.name}</strong>
            {t.batting && <i />}
            <b>{t.score || "—"}</b>
          </div>
        ))}
        <div className="ct-more">
          {match.state === "upcoming" ? "Match details" : "Scorecard"}
          <ArrowRight size={15} />
        </div>
      </Link>
      <button
        aria-label={
          (saved ? "Unsave " : "Save ") + match.teams[0].name + " match"
        }
        aria-pressed={saved}
        onClick={toggle}
      >
        <Star size={17} fill={saved ? "currentColor" : "none"} />
      </button>
    </article>
  );
}
function Scores() {
  const feed = useFeed("");
  const [filter, select] = useState("all");
  const [q, search] = useState("");
  const [saved, save] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ct-stars") || "[]");
    } catch {
      return [];
    }
  });
  const matches = feed.data?.matches || [];
  const live = matches.filter((m) => m.state === "live");
  const lead = live.find((m) => saved.includes(m.id)) || live[0] || matches[0];
  const shown = matches.filter(
    (m) =>
      (filter === "all" ||
        m.state === filter ||
        (filter === "saved" && saved.includes(m.id))) &&
      m.teams.some((t) =>
        t.name.toLowerCase().includes(q.trim().toLowerCase()),
      ),
  );
  function toggle(id) {
    const next = saved.includes(id)
      ? saved.filter((x) => x !== id)
      : [id, ...saved];
    save(next);
    localStorage.setItem("ct-stars", JSON.stringify(next));
  }
  return (
    <>
      <div className="ct-title">
        <h1>Match centre</h1>
        <button onClick={feed.retry} title="Refresh scores">
          <RefreshCw size={14} />
          {feed.data ? "Updated " + stamp(feed.data.updated) : "Refresh"}
        </button>
      </div>
      <Message feed={feed}>
        {lead && (
          <div className="ct-feature">
            <Lead match={lead} />
            <Rankings compact />
          </div>
        )}
        <div className="ct-tools">
          <div className="ct-filter">
            {Object.entries(labels).map(([key, label]) => (
              <button
                aria-pressed={key === filter}
                key={key}
                onClick={() => select(key)}
              >
                {key === "saved" && <Star size={13} />}
                {label}
                {key === "live" && <span>{live.length}</span>}
              </button>
            ))}
          </div>
          <label>
            <Search size={16} />
            <input
              placeholder="Search teams"
              aria-label="Search teams"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>
        <div className="ct-grid">
          {shown.map((m) => (
            <Fixture
              key={m.id}
              match={m}
              saved={saved.includes(m.id)}
              toggle={() => toggle(m.id)}
            />
          ))}
        </div>
        {!shown.length && (
          <div className="ct-empty">
            {filter === "saved"
              ? "Star a match to follow it here."
              : "No matching fixtures."}
            <button
              onClick={() => {
                select("all");
                search("");
              }}
            >
              Show all
            </button>
          </div>
        )}
      </Message>
    </>
  );
}
function Figures({ rows, bowling = false }) {
  const cols = bowling
    ? ["O", "M", "R", "W", "Econ"]
    : ["R", "B", "4s", "6s", "SR"];
  return (
    <table className="ct-table">
      <thead>
        <tr>
          <th>{bowling ? "Bowler" : "Batter"}</th>
          {cols.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td>
              {p.name}
              {p.detail && <small>{p.detail}</small>}
            </td>
            {(bowling
              ? [p.overs, p.maidens, p.runs, p.wickets]
              : [p.runs, p.balls, p.fours, p.sixes]
            ).map((n, i) => (
              <td key={i}>{n ?? "—"}</td>
            ))}
            <td>{p.rate != null ? Number(p.rate).toFixed(2) : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Details() {
  const { id } = useParams();
  const feed = useFeed("/" + id);
  const card = feed.data;
  const [selected, pick] = useState(null);
  const inning =
    card?.innings.find((i) => i.period === selected) || card?.innings.at(-1);
  return (
    <Message feed={feed}>
      {card && (
        <>
          <div className="ct-detail ct-panel">
            <div className="ct-line">
              <State state={card.state} />
              {card.competition}
            </div>
            <h1>{card.teams.map((t) => t.name).join(" vs ")}</h1>
            <p>
              {card.venue} ·{" "}
              {new Date(card.start).toLocaleString([], {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
            {card.teams.map((t) => (
              <div key={t.name} className="ct-team">
                <Mark name={t.name} />
                <strong>{t.name}</strong>
                <b>{t.score || "—"}</b>
              </div>
            ))}
            <div className="ct-line">
              <strong>{card.summary}</strong>
              <small>Checked {stamp(card.updated)}</small>
            </div>
          </div>
          {inning ? (
            <div className="ct-body">
              <section className="ct-panel ct-innings">
                <h2>Scorecard</h2>
                <div className="ct-filter">
                  {card.innings.map((i) => (
                    <button
                      key={i.period}
                      aria-pressed={i === inning}
                      onClick={() => pick(i.period)}
                    >
                      {i.name} · {i.period}
                    </button>
                  ))}
                </div>
                <Figures rows={inning.batters} />
                <div className="ct-total">
                  <span>Extras {inning.extras ?? "—"}</span>
                  <strong>Total {inning.score}</strong>
                </div>
                <Figures rows={inning.bowlers} bowling />
                {!inning.batters.length && (
                  <p className="ct-empty">
                    Player figures have not been published yet.
                  </p>
                )}
              </section>
              <Rankings card={card} />
            </div>
          ) : (
            <p className="ct-empty">
              The scorecard will appear when play begins.
            </p>
          )}
          <a
            className="ct-source"
            href={
              "https://www.espncricinfo.com/ci/engine/match/" + id + ".html"
            }
            target="_blank"
            rel="noreferrer"
          >
            Open at ESPNcricinfo ↗
          </a>
        </>
      )}
    </Message>
  );
}
function Quick() {
  const { token, user } = useAuth();
  const { switchGroup } = useActiveGroup();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const teams = [1, 2].map((n) => ({
      name: form.get("team" + n),
      players: form
        .get("players" + n)
        .split(/[,\n]/)
        .map((x) => x.trim())
        .filter(Boolean),
    }));
    setBusy(true);
    try {
      const response = await fetch(API_BASE_URL + "/api/quick", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ teams, overs: +form.get("overs") }),
      });
      const result = await response.json();
      if (!result.success) throw Error(result.message);
      switchGroup(result.groupId, result.groupName);
      sessionStorage.removeItem("umpire_groups");
      navigate("/umpire/scorer/" + result.matchId);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <form className="ct-panel ct-quick" onSubmit={start}>
      <h1>Score a match</h1>
      <p>
        Start a new group with 2–11 players per side. Enter names separated by
        commas.
      </p>
      {[1, 2].map((n) => (
        <fieldset key={n}>
          <legend>{n === 1 ? "Batting first" : "Bowling first"}</legend>
          <label>
            Team name
            <input
              name={"team" + n}
              maxLength={40}
              placeholder={n === 1 ? "Home XI" : "Away XI"}
              required
            />
          </label>
          <label>
            Players
            <textarea
              name={"players" + n}
              rows={2}
              placeholder={
                n === 1 ? user?.name + ", Arjun, Ishaan" : "Dev, Rohan, Aman"
              }
              required
            />
          </label>
          <small>
            {n === 1
              ? "The first two players open the batting."
              : "The first player bowls the opening over."}
          </small>
        </fieldset>
      ))}
      <label>
        Overs per side
        <input
          name="overs"
          type="number"
          min="1"
          max="50"
          defaultValue="5"
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="ct-primary" disabled={busy}>
        {busy ? "Starting…" : "Start scoring"}
        <ArrowRight size={17} />
      </button>
      <Link to="/umpire">
        Use an existing group or run a toss <ChevronRight size={15} />
      </Link>
    </form>
  );
}
export default function MatchCentre({ page = "scores" }) {
  return (
    <div className="ct">
      <Header />
      <main className="ct-wrap">
        {page !== "scores" && (
          <Link className="ct-back" to="/">
            <ArrowLeft size={16} />
            Match centre
          </Link>
        )}
        {page === "quick" ? (
          <Quick />
        ) : page === "match" ? (
          <Details />
        ) : page === "leaders" ? (
          <Rankings />
        ) : (
          <Scores />
        )}
        <footer>
          {page !== "quick" && (
            <span>
              Scores via ESPNcricinfo and ESPN. Coverage varies and updates may
              be delayed.
            </span>
          )}
          <Link to="/about">About CricTrack</Link>
        </footer>
      </main>
    </div>
  );
}
