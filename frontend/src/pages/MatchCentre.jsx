import { useState, useEffect } from "react";
import {
  Link,
  NavLink,
  useParams,
  useNavigate,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import {
  ArrowRight,
  TrendingUp,
  Clock3,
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
import { IccRankings } from "./IccRankings";
import { Message } from "./FeedMessage";
import { useFeed } from "./useFeed";
import {
  PlayerLink,
  PlayerPage,
  PlayerStats,
  Tournaments,
  SeriesRail,
} from "./Tournament";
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
            Scores
          </NavLink>
          <NavLink to="/tournaments">
            <Trophy size={16} /> Tournaments
          </NavLink>
          <NavLink to="/rankings">Rankings</NavLink>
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
function Lead({ match, saved, toggle }) {
  const feed = useFeed(match ? "/" + match.id : null);
  if (!match) return null;
  const card =
    feed.data?.teams?.length &&
    (!match.teams.some((t) => t.score) || feed.data.teams.some((t) => t.score))
      ? feed.data
      : match;
  const current = card.innings?.at(-1);
  return (
    <article className="ct-main-pick">
      <Link className="ct-hero" to={"/match/" + match.id}>
        <div className="ct-line">
          <span className="ct-toprank">
            <TrendingUp size={14} /> #1
          </span>
          <State state={card.state} />
          <span>
            {match.competition || card.competition || "Featured match"}
          </span>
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
          {card.state === "recent" && card.summary ? (
            card.summary
          ) : current ? (
            <>
              <strong>{current.overs} overs</strong>
              {current.rate != null && (
                <span>CRR {Number(current.rate).toFixed(2)}</span>
              )}
            </>
          ) : card.state === "live" ? (
            card.teams.some((t) => t.score) ? (
              card.summary || "Live scores"
            ) : (
              "Awaiting the first reported score"
            )
          ) : (
            dateLabel(card.start) || card.summary || "Match centre"
          )}
        </div>
        <div className="ct-bottom">
          <span>
            {card.state === "upcoming" ? "Match details" : "View scorecard"}{" "}
            <ArrowRight size={16} />
          </span>
          {card.venue && (
            <small>
              <MapPin size={13} />
              {card.venue}
            </small>
          )}
        </div>
      </Link>
      <StarMatch match={match} saved={saved} toggle={toggle} />
    </article>
  );
}
function MatchLeaders({ card }) {
  const [mode, choose] = useState("batters");
  const feed = useFeed(card ? null : "/leaders");
  const batting = mode === "batters";
  const recent = feed.data?.scope === "recent";
  const local = card?.innings
    .flatMap((i) => i[mode].map((p) => ({ ...p, period: i.period })))
    .sort((a, b) =>
      batting
        ? b.runs - a.runs || a.balls - b.balls
        : b.wickets - a.wickets || a.runs - b.runs,
    );
  const rows = local || feed.data?.[mode] || [];
  return (
    <section className="ct-panel ct-leaders">
      <div className="ct-line">
        <h2>
          <Trophy size={19} />
          {card
            ? "Match leaders"
            : recent
              ? "Recent leaderboards"
              : "Live leaderboards"}
        </h2>
      </div>
      <div className="ct-segment">
        {["batters", "bowlers"].map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>
            {m === "batters" ? "Most runs" : "Most wickets"}
          </button>
        ))}
      </div>
      <Message feed={card ? { data: card } : feed}>
        {!card && (
          <p className="ct-sub">
            Individual innings from {feed.data?.available} of {feed.data?.total}{" "}
            {recent ? "recent" : "live"} matches with published figures. Select
            a player to see the scorecard.
          </p>
        )}
        {!rows.length ? (
          <div className="ct-empty">No player figures published yet.</div>
        ) : (
          rows.slice(0, 25).map((p, i) => {
            const external = card && String(p.id).startsWith("cb-");
            const Tag = external ? "a" : Link;
            return (
              <Tag
                key={[p.matchId, p.period, p.id].join("-")}
                {...(external
                  ? { href: p.profile, target: "_blank", rel: "noreferrer" }
                  : {
                      to: card ? "/player/" + p.id : "/match/" + p.matchId,
                      state: card ? { player: p } : undefined,
                    })}
                className="ct-rank"
              >
                <small>{String(i + 1).padStart(2, "0")}</small>
                <Mark name={p.team || "XI"} />
                <div>
                  <strong>{p.name}</strong>
                  <span>
                    {p.team}· Innings {p.period}
                  </span>
                </div>
                <span>{batting ? p.balls + " balls" : p.overs + " ov"}</span>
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
function dateLabel(value) {
  return value
    ? new Date(value).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
}
function StarMatch({ match, saved, toggle }) {
  return (
    <button
      className="ct-star"
      aria-label={
        (saved ? "Unsave " : "Save ") + match.teams[0].name + " match"
      }
      aria-pressed={saved}
      onClick={toggle}
    >
      <Star size={17} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
function Fixture({ match, saved, toggle, rank }) {
  return (
    <article className="ct-panel ct-card">
      <Link to={"/match/" + match.id}>
        <div className="ct-cardtop">
          <State state={match.state} />
          <small>{dateLabel(match.start)}</small>
          {rank && (
            <span className="ct-toprank">
              <TrendingUp size={12} /> #{rank}
            </span>
          )}
        </div>
        <div className="ct-league">
          {match.competition || match.description || "Cricket"}
        </div>
        {match.teams.map((t) => (
          <div className="ct-team" key={t.name}>
            <Mark name={t.name} />
            <strong>{t.name}</strong>
            {t.batting && <i />}
            <b>{t.score?.split(" (")[0] || "—"}</b>
          </div>
        ))}
        <div className="ct-note">
          {match.state === "upcoming"
            ? [match.description, match.venue].filter(Boolean).join(" · ")
            : match.state === "live" && !match.teams.some((t) => t.score)
              ? "Score update pending"
              : match.summary || match.venue}
        </div>
        <div className="ct-more">
          {match.state === "upcoming" ? "Match details" : "Scorecard"}
          <ArrowRight size={15} />
        </div>
      </Link>
      <StarMatch match={match} saved={saved} toggle={toggle} />
    </article>
  );
}
const previewSize = 12;
function Scores({ season = false }) {
  const { league, year } = useParams();
  const [params, update] = useSearchParams();
  const date = params.get("date") || "";
  const series = season ? league + "/" + year : "";
  const feed = useFeed(
    series ? "/series/" + series : date ? "/day/" + date : "",
  );
  const stats = season && params.get("tab") === "players";
  const [filter, select] = useState("all");
  const [q, search] = useState("");
  const [competition, choose] = useState("");
  const [saved, save] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ct-stars") || "[]");
    } catch {
      return [];
    }
  });
  const [expanded, expand] = useState(false);
  const [order, changeOrder] = useState("popular");
  const popular = order === "popular";
  const matches = [...(feed.data?.matches || [])];
  if (!popular) matches.sort((a, b) => a.scheduleOrder - b.scheduleOrder);
  const live = matches.filter((m) => m.state === "live");
  const competitions = [
    ...new Set(matches.map((m) => m.competition).filter(Boolean)),
  ];
  const query = q.trim().toLowerCase();
  const shown = matches.filter(
    (m) =>
      (filter === "all" ||
        m.state === filter ||
        (filter === "saved" && saved.includes(m.id))) &&
      (!competition || m.competition === competition) &&
      [
        m.competition,
        m.venue,
        ...m.teams.flatMap((t) => [t.name, t.abbr]),
      ].some((s) => s?.toLowerCase().includes(query)),
  );
  const visible = season || expanded ? shown : shown.slice(0, previewSize);
  const featured =
    !season && popular && !date && !query && !competition && filter === "all";
  const picks = featured ? visible.slice(0, 3) : [];
  function matchProps(match) {
    return {
      match,
      saved: saved.includes(match.id),
      toggle: () => toggle(match.id),
    };
  }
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
        <h1>{season ? feed.data?.name || "Tournament" : "Match centre"}</h1>
        <button onClick={feed.retry} title="Refresh scores">
          <RefreshCw size={14} />
          {feed.data ? "Updated " + stamp(feed.data.updated) : "Refresh"}
        </button>
      </div>
      {!season && <SeriesRail />}
      {season && (
        <div className="ct-segment">
          <button aria-pressed={!stats} onClick={() => update({})}>
            Matches
          </button>
          <button
            aria-pressed={stats}
            onClick={() => update({ tab: "players" })}
          >
            Player stats
          </button>
        </div>
      )}
      {!season && (
        <div className="ct-dates">
          <label>
            Match day{" "}
            <input
              type="date"
              aria-label="Match day"
              value={date}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(e) => {
                expand(false);
                update(e.target.value ? { date: e.target.value } : {});
                choose("");
                select("all");
                search("");
              }}
            />
          </label>
          {date ? (
            <button
              onClick={() => {
                expand(false);
                update({});
                select("all");
                search("");
                choose("");
              }}
            >
              Back to latest
            </button>
          ) : (
            <span>Yesterday · Today · Tomorrow</span>
          )}
        </div>
      )}
      {!season && !date && feed.error && !feed.data && <IccRankings compact />}
      <Message feed={feed}>
        {feed.data?.partial && (
          <p className="ct-alert">
            Only part of this schedule is available from the provider.
          </p>
        )}
        {stats ? (
          <PlayerStats series={series} name={feed.data?.name} />
        ) : (
          <>
            <div className="ct-tools">
              <div className="ct-filter">
                {Object.entries(labels).map(([key, label]) => (
                  <button
                    aria-pressed={key === filter}
                    key={key}
                    onClick={() => {
                      expand(false);
                      select(key);
                    }}
                  >
                    {key === "saved" && <Star size={13} />}
                    {label}
                    {key === "live" && <span>{live.length}</span>}
                  </button>
                ))}
              </div>
              {!season && (
                <select
                  className="ct-select"
                  aria-label="Filter tournament"
                  value={competition}
                  onChange={(e) => {
                    expand(false);
                    choose(e.target.value);
                  }}
                >
                  <option value="">All tournaments</option>
                  {competitions.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              )}
              <label>
                <Search size={16} />
                <input
                  placeholder="Team, series or venue"
                  aria-label="Search teams"
                  value={q}
                  onChange={(e) => {
                    expand(false);
                    search(e.target.value);
                  }}
                />
              </label>
            </div>
            <div className="ct-order">
              <div
                className="ct-segment"
                role="group"
                aria-label="Sort matches"
              >
                <button
                  aria-pressed={popular}
                  onClick={() => {
                    expand(false);
                    changeOrder("popular");
                  }}
                >
                  <TrendingUp size={15} />
                  Popular
                </button>
                <button
                  aria-pressed={!popular}
                  onClick={() => {
                    expand(false);
                    changeOrder("time");
                  }}
                >
                  <Clock3 size={14} />
                  Match time
                </button>
              </div>
              <span>
                {visible.length < shown.length && visible.length + " of "}
                {shown.length} {shown.length === 1 ? "match" : "matches"}
              </span>
              {popular && (
                <details>
                  <summary>How we rank</summary>
                  <p>
                    We estimate fan interest using worldwide views of English
                    Wikipedia team and competition pages from Dec 2025 to Nov
                    2026, where available. Live scores, internationals and
                    knockout games get more weight. Broadcast viewer counts are
                    unavailable.
                  </p>
                </details>
              )}
            </div>
            {(competition || season) && shown[0]?.series && (
              <div className="ct-count">
                <Link to={"/tournaments/" + shown[0].series + "?tab=players"}>
                  Tournament player stats <ChevronRight size={14} />
                </Link>
              </div>
            )}
            {featured && (
              <div className="ct-feature">
                <section className="ct-picks" aria-label="Featured matches">
                  {picks.length === 3 ? (
                    <>
                      <Lead {...matchProps(picks[0])} />
                      {picks.slice(1).map((match, i) => (
                        <Fixture
                          key={match.id}
                          {...matchProps(match)}
                          rank={i + 2}
                        />
                      ))}
                    </>
                  ) : (
                    picks.map((m, i) => (
                      <Fixture key={m.id} {...matchProps(m)} rank={i + 1} />
                    ))
                  )}
                </section>
                <IccRankings compact />
              </div>
            )}
            <div className="ct-grid" id="fixture-list">
              {visible.slice(picks.length).map((m, i) => (
                <Fixture
                  key={m.id}
                  {...matchProps(m)}
                  rank={!featured && popular && i < 3 ? i + 1 : null}
                />
              ))}
            </div>
            {!season && shown.length > previewSize && (
              <button
                className="ct-show"
                aria-expanded={expanded}
                aria-controls="fixture-list"
                onClick={() => {
                  expand(!expanded);
                  if (expanded)
                    document.querySelector(".ct-order")?.scrollIntoView();
                }}
              >
                {expanded
                  ? "Show fewer"
                  : "See more (" + (shown.length - previewSize) + ")"}
                <ChevronRight size={16} />
              </button>
            )}
            {!shown.length && (
              <div className="ct-empty">
                {!matches.length
                  ? "No fixtures published for this day."
                  : filter === "live" && !live.length
                    ? "No live matches reported."
                    : filter === "saved"
                      ? "Star a match to follow it here."
                      : "No matching fixtures."}
                <button
                  onClick={() => {
                    select("all");
                    search("");
                    choose("");
                    if (!matches.length) update({});
                  }}
                >
                  Show all
                </button>
              </div>
            )}
          </>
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
              <PlayerLink player={p} />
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
              {card.series ? (
                <Link to={"/tournaments/" + card.series}>
                  {card.competition} ›
                </Link>
              ) : (
                card.competition
              )}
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
          {card.source && (
            <p className="ct-sub">
              Live scorecard from Cricbuzz. Player links open their profiles
              there.
            </p>
          )}
          {card.series && (
            <Link
              className="ct-morestats"
              to={"/tournaments/" + card.series + "?tab=players"}
            >
              <Trophy size={16} />
              Tournament player stats <ChevronRight size={15} />
            </Link>
          )}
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
              <MatchLeaders card={card} />
            </div>
          ) : (
            <p className="ct-empty">
              {card.state === "upcoming"
                ? "The scorecard will appear when play begins."
                : "The provider has not published innings figures. Check back for updates."}
            </p>
          )}
          {card.players?.length > 0 && (
            <section className="ct-panel ct-rosters">
              <h2>Match lineups</h2>
              <p className="ct-sub">Select a player for career figures.</p>
              <div>
                {card.teams.map((team) => (
                  <section key={team.name}>
                    <h3>{team.name}</h3>
                    {card.players
                      .filter((p) => p.team === team.name)
                      .map((p) => (
                        <div key={p.id}>
                          <PlayerLink player={p} scope="Match" />
                          <small>
                            {p.captain ? "Captain · " : ""}
                            {p.role}
                          </small>
                        </div>
                      ))}
                  </section>
                ))}
              </div>
            </section>
          )}
          <a
            className="ct-source"
            href={
              card.source ||
              "https://www.espncricinfo.com/ci/engine/match/" + id + ".html"
            }
            target="_blank"
            rel="noreferrer"
          >
            Open at {card.source ? "Cricbuzz" : "ESPNcricinfo"} ↗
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
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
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
        {page === "tournaments" ? (
          <Tournaments />
        ) : page === "series" ? (
          <Scores season />
        ) : page === "player" ? (
          <PlayerPage />
        ) : page === "quick" ? (
          <Quick />
        ) : page === "match" ? (
          <Details />
        ) : page === "leaders" ? (
          <MatchLeaders />
        ) : page === "rankings" ? (
          <IccRankings />
        ) : (
          <Scores />
        )}
        <footer>
          {page !== "quick" && (
            <span>
              Scores via ESPN, ESPNcricinfo and Cricbuzz. Coverage varies and
              updates may be delayed.
            </span>
          )}
          <Link to="/about">About CricTrack</Link>
        </footer>
      </main>
    </div>
  );
}
